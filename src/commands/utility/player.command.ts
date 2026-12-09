import type { proto } from "baileys";
import { buildPlayerHelp } from "../../core/player/player.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "❤️ *Player usage*",
  "• `/player help` — player commands menu",
].join("\n");

/**
 * Player hub entry points, e.g. /player help.
 * Action commands (like /hp) stay on their own handlers.
 */
export class PlayerCommand implements CommandHandler {
  command = Commands.PLAYER;
  description = "Player menu: /player help";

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

    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());

    if (parts.length === 1 && parts[0] === "help") {
      await sendMessageToGroup(groupSender, buildPlayerHelp());
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }
}
