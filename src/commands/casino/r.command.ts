import type { proto } from "baileys";
import {
  isEuropeanNumber,
  rouletteBetBook,
  rouletteMachine,
  type RouletteBet,
  type RouletteBetType,
} from "../../core/casino/roulette";
import {
  reactToMessage,
  sendMessageToGroup,
} from "../../core/whatsapp/send-message";
import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Ruleta*",
  "",
  "`/r <numbers...> <amount>`",
  "`/r red|black <amount>`",
  "`/r even|odd <amount>`",
  "Ejemplos: `/r 34 31 20 22 10` · `/r red 25` · `/r odd 10`",
  "",
  "Más ayuda: `/roulette rules`",
].join("\n");

const REACT_OK = "✅";
const REACT_NO = "❌";

const OUTSIDE_TYPES = new Set<RouletteBetType>([
  "red",
  "black",
  "even",
  "odd",
]);

export class RCommand implements CommandHandler {
  command = Commands.R;
  description = "Place a Roulette bet (only while Roulette is running)";
  requiresCasino = true;

  private readonly walletService = new WalletService();
  private readonly casinoBankService = new CasinoBankService();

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
        `❌ @${removeLidSuffix(userSender)} bet rejected: ${reason}`,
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

    if (!rouletteMachine.isRunning(groupSender)) {
      await reject("Roulette is not running.");
      return;
    }

    if (rouletteMachine.isSuspended(groupSender)) {
      rouletteMachine.resume(groupSender);
    }

    if (!rouletteMachine.isBettingOpen(groupSender)) {
      await reject("betting is closed.");
      return;
    }

    const parsed = parseRBet(message);
    if (!parsed.ok) {
      await reject(parsed.error);
      return;
    }

    const totalStake =
      parsed.type === "straight"
        ? parsed.amount * parsed.values.length
        : parsed.amount;

    const debited = await this.walletService.debit(
      groupSender,
      userSender,
      totalStake,
    );
    if (!debited) {
      await reject("insufficient balance.");
      return;
    }

    await this.casinoBankService.creditFromGame("roulette", totalStake);

    const displayName = msgObj?.pushName?.trim() || undefined;

    const bet: RouletteBet = {
      userJid: userSender,
      type: parsed.type,
      amount: parsed.amount,
      values: parsed.values,
      displayName,
    };

    const result = rouletteBetBook.placeBet(groupSender, bet);

    if (!result.ok) {
      try {
        await this.casinoBankService.debitForGame("roulette", totalStake);
        await this.walletService.credit(groupSender, userSender, totalStake);
      } catch (error) {
        logger.error("Failed to reverse Roulette stake after already_bet", {
          groupSender,
          userSender,
          totalStake,
          error,
        });
      }
      await reject("already bet this round.");
      return;
    }

    rouletteMachine.recordBet(groupSender);
    await react(REACT_OK);
  }
}

type ParseOk = {
  ok: true;
  type: RouletteBetType;
  values: number[];
  amount: number;
};
type ParseErr = { ok: false; error: string };

function parseRBet(message: string): ParseOk | ParseErr {
  const parts = message.trim().split(/\s+/);
  if (parts.length < 3) {
    return { ok: false, error: "invalid format." };
  }

  const amountRaw = parts[parts.length - 1] ?? "";
  const amount = parseAmount(amountRaw);
  if (amount == null) {
    return { ok: false, error: "amount must be a whole number greater than 0." };
  }

  const middle = parts.slice(1, -1);
  if (middle.length === 0) {
    return { ok: false, error: "invalid format." };
  }

  // /r red|black|even|odd <amount>
  if (middle.length === 1) {
    const kind = (middle[0] ?? "").toLowerCase();
    if (OUTSIDE_TYPES.has(kind as RouletteBetType)) {
      return {
        ok: true,
        type: kind as RouletteBetType,
        values: [],
        amount,
      };
    }
  }

  // /r <numbers...> <amount>
  const numbers: number[] = [];
  const seen = new Set<number>();

  for (const tok of middle) {
    const n = parseIntToken(tok);
    if (n == null || !isEuropeanNumber(n)) {
      return { ok: false, error: `invalid pocket "${tok}" (use 0–36).` };
    }
    if (seen.has(n)) {
      return { ok: false, error: `duplicate pocket ${n}.` };
    }
    seen.add(n);
    numbers.push(n);
  }

  return { ok: true, type: "straight", values: numbers, amount };
}

function parseIntToken(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

function parseAmount(raw: string): number | null {
  const n = parseIntToken(raw);
  if (n == null || n <= 0) return null;
  return n;
}
