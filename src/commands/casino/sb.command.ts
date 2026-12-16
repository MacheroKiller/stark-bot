import type { proto } from "baileys";
import {
  sicBoBetBook,
  sicBoMachine,
  type SicBoBet,
  type SicBoBetType,
} from "../../core/casino/sic-bo";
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
  "*Sic Bo*",
  "",
  "`/sb small|big|odd|even <amount>`",
  "`/sb single|double|triple <1-6> <amount>`",
  "`/sb total <4-17> <amount>`",
  "Ejemplo: `/sb big 10`",
  "",
  "Más ayuda: `/sic bo rules`",
].join("\n");

const TOTAL_MIN = 4;
const TOTAL_MAX = 17;
const FACE_MIN = 1;
const FACE_MAX = 6;

const SIDE_TYPES = new Set<SicBoBetType>(["small", "big", "odd", "even"]);
const FACE_TYPES = new Set<SicBoBetType>(["single", "double", "triple"]);

const REACT_OK = "✅";
const REACT_NO = "❌";

export class SbCommand implements CommandHandler {
  command = Commands.SB;
  description = "Place a Sic Bo bet (only while Sic Bo is running)";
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

    if (!sicBoMachine.isRunning(groupSender)) {
      await reject("Sic Bo is not running.");
      return;
    }

    // Idle pause: first /sb wakes the table and opens a fresh betting round.
    if (sicBoMachine.isSuspended(groupSender)) {
      sicBoMachine.resume(groupSender);
    }

    if (!sicBoMachine.isBettingOpen(groupSender)) {
      await reject("betting is closed.");
      return;
    }

    const parsed = parseSbBet(message);
    if (!parsed.ok) {
      const reason =
        parsed.error === USAGE || parsed.error.includes(USAGE)
          ? "invalid format."
          : (parsed.error.split("\n")[0] ?? "invalid bet.");
      await reject(reason);
      return;
    }

    const stake = parsed.amount;

    const debited = await this.walletService.debit(
      groupSender,
      userSender,
      stake,
    );
    if (!debited) {
      await reject("insufficient balance.");
      return;
    }

    await this.casinoBankService.creditFromGame("sicBo", stake);

    const displayName = msgObj?.pushName?.trim() || undefined;

    const bet: SicBoBet = {
      userJid: userSender,
      type: parsed.type,
      amount: stake,
      value: parsed.value,
      displayName,
    };

    const result = sicBoBetBook.placeBet(groupSender, bet);

    if (!result.ok) {
      try {
        await this.casinoBankService.debitForGame("sicBo", stake);
        await this.walletService.credit(groupSender, userSender, stake);
      } catch (error) {
        logger.error("Failed to reverse Sic Bo stake after already_bet", {
          groupSender,
          userSender,
          stake,
          error,
        });
      }
      await reject("already bet this round.");
      return;
    }

    sicBoMachine.recordBet(groupSender);
    await react(REACT_OK);
  }
}

type ParseOk = {
  ok: true;
  type: SicBoBetType;
  amount: number;
  value?: number;
};

type ParseErr = { ok: false; error: string };

function parseSbBet(message: string): ParseOk | ParseErr {
  const parts = message.trim().split(/\s+/);
  const kind = parts[1]?.toLowerCase();

  if (!kind) {
    return { ok: false, error: USAGE };
  }

  if (SIDE_TYPES.has(kind as SicBoBetType)) {
    if (parts.length !== 3) {
      return { ok: false, error: USAGE };
    }
    const amount = parseAmount(parts[2] ?? "");
    if (amount == null) {
      return {
        ok: false,
        error: "Bet must be a whole number greater than 0.",
      };
    }
    return { ok: true, type: kind as SicBoBetType, amount };
  }

  if (kind === "total") {
    if (parts.length !== 4) {
      return { ok: false, error: USAGE };
    }
    const value = parseIntToken(parts[2] ?? "");
    const amount = parseAmount(parts[3] ?? "");
    if (value == null || amount == null) {
      return { ok: false, error: `Invalid numbers.\n${USAGE}` };
    }
    if (value < TOTAL_MIN || value > TOTAL_MAX) {
      return {
        ok: false,
        error: `Total must be an integer from ${TOTAL_MIN} to ${TOTAL_MAX}.`,
      };
    }
    return { ok: true, type: "total", value, amount };
  }

  if (FACE_TYPES.has(kind as SicBoBetType)) {
    if (parts.length !== 4) {
      return { ok: false, error: USAGE };
    }
    const value = parseIntToken(parts[2] ?? "");
    const amount = parseAmount(parts[3] ?? "");
    if (value == null || amount == null) {
      return { ok: false, error: `Invalid numbers.\n${USAGE}` };
    }
    if (value < FACE_MIN || value > FACE_MAX) {
      return {
        ok: false,
        error: `Face number must be an integer from ${FACE_MIN} to ${FACE_MAX}.`,
      };
    }
    return { ok: true, type: kind as SicBoBetType, value, amount };
  }

  return { ok: false, error: USAGE };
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
