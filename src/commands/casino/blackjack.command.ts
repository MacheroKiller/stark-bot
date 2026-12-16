import type { proto } from "baileys";
import { buildBlackjackHelp } from "../../core/casino/casino.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Blackjack*",
  "",
  "`/blackjack rules` — reglas y comandos",
].join("\n");

export class BlackjackCommand implements CommandHandler {
  command = Commands.BLACKJACK;
  description = "Casino game rules: /blackjack rules";
  requiresCasino = true;

  async execute(
    message: string,
    groupSender: string,
    _userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/).slice(1).map((p) => p.toLowerCase());

    if (parts.length === 1 && parts[0] === "rules") {
      await sendMessageToGroup(groupSender, buildBlackjackHelp());
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }
}
