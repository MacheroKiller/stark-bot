import type { proto } from "baileys";
import { buildPlayerHelp } from "../../core/player/player.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "*Jugador*",
  "",
  "`/player help` — menú de jugador",
  "",
  "Más ayuda: `/help player`",
].join("\n");

/**
 * Player hub entry points, e.g. /player help.
 * Action commands (like /hp) stay on their own handlers.
 */
export class PlayerCommand implements CommandHandler {
  command = Commands.PLAYER;
  description = "Menú de jugador: /player help";
  requiresCasino = true;

  async execute(
    message: string,
    groupSender: string,
    _userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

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
