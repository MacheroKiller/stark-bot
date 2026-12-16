import type { proto } from "baileys";
import { buildCoinflipHelp } from "../../core/casino/casino.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Coinflip*",
  "",
  "`/coinflip rules` — reglas y comandos",
].join("\n");

/**
 * Game-rules entry points, e.g. /coinflip rules.
 * Flips stay on /cf — no admin table (always available when casino is on).
 */
export class CoinflipCommand implements CommandHandler {
  command = Commands.COINFLIP;
  description = "Casino game rules: /coinflip rules";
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

    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());

    if (parts.length === 1 && parts[0] === "rules") {
      await sendMessageToGroup(groupSender, buildCoinflipHelp());
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }
}
