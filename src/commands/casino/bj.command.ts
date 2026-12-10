import type { proto } from "baileys";
import { blackjackMachine } from "../../core/casino/blackjack";
import {
  reactToMessage,
  sendMessageToGroup,
} from "../../core/whatsapp/send-message";
import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { parseBjCommand } from "./bj.parse";

export { parseBjCommand, type BjParseResult } from "./bj.parse";

const USAGE = [
  "*Blackjack*",
  "",
  "`/bj <amount>` — entrar a la ronda",
  "`/bj hit` — pedir otra carta",
  "`/bj stand` — quedarse",
  "Ejemplo: `/bj 100`",
  "",
  "Más ayuda: `/blackjack rules`",
].join("\n");

const REACT_OK = "✅";
const REACT_NO = "❌";

export class BjCommand implements CommandHandler {
  command = Commands.BJ;
  description = "Play blackjack: /bj <amount>, /bj hit, /bj stand";

  constructor(
    private readonly walletService: WalletService = new WalletService(),
    private readonly casinoBankService: CasinoBankService = new CasinoBankService(),
    private readonly groupService: GroupService = new GroupService(),
  ) {}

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
        `❌ @${removeLidSuffix(userSender)} blackjack rechazado: ${reason}`,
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
        "el casino no está activo. Pide al owner que use /casino enable.",
      );
      return;
    }

    const parsed = parseBjCommand(message);
    if (!parsed.ok) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    if (!blackjackMachine.isRunning(groupSender)) {
      await reject("la mesa de blackjack no está abierta.");
      return;
    }

    if (parsed.kind === "hit" || parsed.kind === "stand") {
      const result =
        parsed.kind === "hit"
          ? blackjackMachine.hit(groupSender, userSender)
          : blackjackMachine.stand(groupSender, userSender);
      if (!result.ok) {
        await reject(result.reason);
        return;
      }
      await react(REACT_OK);
      return;
    }

    if (!blackjackMachine.isBettingOpen(groupSender)) {
      await reject("las apuestas están cerradas.");
      return;
    }

    const debited = await this.walletService.debit(
      groupSender,
      userSender,
      parsed.amount,
    );
    if (!debited) {
      await reject("saldo insuficiente.");
      return;
    }

    try {
      await this.casinoBankService.creditFromGame("blackjack", parsed.amount);
    } catch (error) {
      await this.walletService.credit(groupSender, userSender, parsed.amount);
      logger.error("Blackjack bank credit failed", { groupSender, error });
      await reject("no se pudo registrar la apuesta.");
      return;
    }

    const joined = await blackjackMachine.join(
      groupSender,
      userSender,
      parsed.amount,
      msgObj?.pushName?.trim() || undefined,
    );

    if (!joined.ok) {
      try {
        await this.casinoBankService.debitForGame("blackjack", parsed.amount);
        await this.walletService.credit(groupSender, userSender, parsed.amount);
      } catch (error) {
        logger.error("Failed to reverse blackjack stake", {
          groupSender,
          userSender,
          amount: parsed.amount,
          error,
        });
      }
      await reject(joined.reason);
      return;
    }

    await react(REACT_OK);
  }
}
