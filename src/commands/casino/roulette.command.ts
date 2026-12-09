import type { proto } from "baileys";
import { buildRouletteHelp } from "../../core/casino/casino.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "🎡 *Roulette usage*",
  "• `/roulette rules` — game rules and commands",
].join("\n");

/**
 * Game-rules entry points, e.g. /roulette rules.
 * Betting stays on /r; admin table controls stay on /casino roulette.
 */
export class RouletteCommand implements CommandHandler {
  command = Commands.ROULETTE;
  description = "Casino game rules: /roulette rules";

  async execute(
    message: string,
    groupSender: string,
    _userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "This command only works inside a group.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/).slice(1).map((p) => p.toLowerCase());

    if (parts.length === 1 && parts[0] === "rules") {
      await sendMessageToGroup(groupSender, buildRouletteHelp());
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }
}
