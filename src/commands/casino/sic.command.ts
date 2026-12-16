import type { proto } from "baileys";
import { buildSicBoHelp } from "../../core/casino/casino.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Sic Bo*",
  "",
  "`/sic bo rules` — reglas y comandos",
].join("\n");

/**
 * Game-rules entry points, e.g. /sic bo rules.
 * Betting stays on /sb; admin table controls stay on /casino sic bo.
 */
export class SicCommand implements CommandHandler {
  command = Commands.SIC;
  description = "Casino game rules: /sic bo rules";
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

    if (parts.length === 2 && parts[0] === "bo" && parts[1] === "rules") {
      await sendMessageToGroup(groupSender, buildSicBoHelp());
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }
}
