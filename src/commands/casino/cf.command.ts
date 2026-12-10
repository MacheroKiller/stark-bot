import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import {
  formatMachineMalfunctionLine,
  maybeMachineMalfunction,
} from "../../core/casino/casino-malfunction";
import {
  casinoWinStreak,
  formatCasinoRevengeLine,
  maybeCasinoRevenge,
} from "../../core/casino/casino-revenge";
import {
  coinflipCooldown,
  flipCoin,
  getCoinflipOdds,
  isCoinSide,
  payoutAmount,
  profitAmount,
  renderCoinflipGif,
  type CoinSide,
} from "../../core/casino/coinflip";
import {
  applyGainMultiplier,
  drugBuffs,
  lostStakeSaved,
} from "../../core/player/drug-buffs";
import {
  reactToMessage,
  sendGifToGroup,
  sendMessageToGroup,
} from "../../core/whatsapp/send-message";
import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Coinflip*",
  "",
  "`/cf head|tail <amount>`",
  "Ejemplo: `/cf head 10`",
  "",
  "Más ayuda: `/coinflip rules`",
].join("\n");

const REACT_OK = "✅";
const REACT_NO = "❌";
const GAME_ID = "coinflip" as const;

export class CfCommand implements CommandHandler {
  command = Commands.CF;
  description =
    "Flip a coin: /cf head|tail <amount> (15s cooldown, always on)";

  private readonly walletService = new WalletService();
  private readonly casinoBankService = new CasinoBankService();
  private readonly groupService = new GroupService();

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const key = msgObj?.key;

    const react = async (emoji: string): Promise<void> => {
      if (!key?.id) return;
      await reactToMessage(groupSender, key, emoji);
    };

    const reject = async (reason: string): Promise<void> => {
      await react(REACT_NO);
      await sendMessageToGroup(
        groupSender,
        `❌ @${removeLidSuffix(userSender)} coinflip rejected: ${reason}`,
        [userSender],
      );
    };

    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const group = await this.groupService.findByWhatsappId(groupSender);
    if (!this.groupService.isCasinoEnabled(group)) {
      await reject(
        "casino is not enabled. Ask the bot owner to run /casino enable.",
      );
      return;
    }

    const remaining = coinflipCooldown.remainingMs(groupSender, userSender);
    if (remaining > 0) {
      const secs = Math.ceil(remaining / 1000);
      await reject(`wait ${secs}s before flipping again.`);
      return;
    }

    const parsed = parseCfBet(message);
    if (!parsed.ok) {
      await reject(parsed.error);
      return;
    }

    const { call, amount: stake } = parsed;

    if (!coinflipCooldown.tryAcquire(groupSender, userSender)) {
      const secs = Math.ceil(
        coinflipCooldown.remainingMs(groupSender, userSender) / 1000,
      );
      await reject(`wait ${secs}s before flipping again.`);
      return;
    }

    const debited = await this.walletService.debit(
      groupSender,
      userSender,
      stake,
    );
    if (!debited) {
      coinflipCooldown.release(groupSender, userSender);
      await reject("insufficient balance.");
      return;
    }

    await this.casinoBankService.creditFromGame(GAME_ID, stake);

    const result = flipCoin();
    const odds = getCoinflipOdds(call, result);

    let balance: number | undefined;
    let outcomeLine: string;

    let revengeLine: string | undefined;
    let malfunctionLine: string | undefined;

    if (odds != null) {
      const payout = payoutAmount(stake, odds);
      const profit = profitAmount(stake, odds);
      const perico = drugBuffs.has(groupSender, userSender, "gain_x2");
      const creditedPayout = applyGainMultiplier(payout, perico);
      const creditedProfit = applyGainMultiplier(profit, perico);

      try {
        await this.casinoBankService.debitForGame(GAME_ID, payout);
        const wallet = await this.walletService.credit(
          groupSender,
          userSender,
          creditedPayout,
        );
        balance = wallet.balance;
      } catch (error) {
        logger.error("Coinflip payout transfer failed", {
          groupSender,
          userSender,
          payout: creditedPayout,
          error,
        });
      }

      outcomeLine = perico
        ? `WIN +${formatCopCurrency(creditedProfit)} (+50% Perico · odds ${odds}:1 · stake ${formatCopCurrency(stake)})`
        : `WIN +${formatCopCurrency(profit)} (odds ${odds}:1 · stake ${formatCopCurrency(stake)})`;

      try {
        const malfunction = await maybeMachineMalfunction({
          groupJid: groupSender,
          userJid: userSender,
          gameId: GAME_ID,
          wonAmount: creditedProfit,
          walletService: this.walletService,
          casinoBankService: this.casinoBankService,
        });
        if (malfunction) {
          balance = malfunction.balanceAfter;
          malfunctionLine = formatMachineMalfunctionLine(malfunction);
        }
      } catch (error) {
        logger.error("Coinflip machine malfunction failed", {
          groupSender,
          userSender,
          error,
        });
      }

      try {
        const revenge = await maybeCasinoRevenge({
          groupJid: groupSender,
          userJid: userSender,
          walletService: this.walletService,
          casinoBankService: this.casinoBankService,
        });
        if (revenge) {
          balance = revenge.balanceAfter;
          revengeLine = formatCasinoRevengeLine(revenge);
        }
      } catch (error) {
        logger.error("Coinflip casino revenge failed", {
          groupSender,
          userSender,
          error,
        });
      }
    } else {
      casinoWinStreak.recordLoss(groupSender, userSender);
      const saved = lostStakeSaved(groupSender, userSender);
      if (saved) {
        try {
          await this.casinoBankService.debitForGame(GAME_ID, stake);
          const wallet = await this.walletService.credit(
            groupSender,
            userSender,
            stake,
          );
          balance = wallet.balance;
          outcomeLine = `LOSE · stake returned ${formatCopCurrency(stake)} (Happy Brownies)`;
        } catch (error) {
          logger.error("Coinflip Happy Brownies refund failed", {
            groupSender,
            userSender,
            stake,
            error,
          });
          outcomeLine = `LOSE −${formatCopCurrency(stake)}`;
        }
      } else {
        outcomeLine = `LOSE −${formatCopCurrency(stake)}`;
      }
      if (balance == null) {
        try {
          const wallet = await this.walletService.findWallet(
            groupSender,
            userSender,
          );
          balance = wallet?.balance;
        } catch (error) {
          logger.error("Coinflip balance lookup failed", {
            groupSender,
            userSender,
            error,
          });
        }
      }
    }

    const balancePart = balance != null ? ` · balance *${formatCopCurrency(balance)}*` : "";
    const caption = [
      `🪙 *Coinflip* · *${result}*`,
      `@${removeLidSuffix(userSender)} called *${call}* · ${outcomeLine}${balancePart}`,
      ...(malfunctionLine ? [malfunctionLine] : []),
      ...(revengeLine ? [revengeLine] : []),
    ].join("\n");
    const mentions = [userSender];

    await react(REACT_OK);

    try {
      const gif = await renderCoinflipGif(result);
      await sendGifToGroup(groupSender, gif, caption, mentions);
    } catch (error) {
      logger.error("Coinflip GIF encode/send failed; falling back to text", {
        groupSender,
        userSender,
        result,
        error,
      });
      await sendMessageToGroup(groupSender, caption, mentions);
    }
  }
}

type ParseOk = { ok: true; call: CoinSide; amount: number };
type ParseErr = { ok: false; error: string };

function parseCfBet(message: string): ParseOk | ParseErr {
  const parts = message.trim().split(/\s+/);
  const callRaw = parts[1]?.toLowerCase();
  const amountRaw = parts[2];

  if (!callRaw || amountRaw == null || parts.length !== 3) {
    return { ok: false, error: "invalid format." };
  }

  if (!isCoinSide(callRaw)) {
    return { ok: false, error: "call must be head or tail." };
  }

  const amount = parseAmount(amountRaw);
  if (amount == null) {
    return {
      ok: false,
      error: "amount must be a whole number greater than 0.",
    };
  }

  return { ok: true, call: callRaw, amount };
}

function parseAmount(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}
