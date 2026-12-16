import type { proto } from "baileys";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { DEFAULT_PLAYER_HP } from "../../database/interfaces/user.interface";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Vida*",
  "",
  "`/hp me` — tu vida",
  "`/hp @user` — vida de otro jugador",
  "",
  "Más ayuda: `/help player`",
].join("\n");

const HEART_SLOTS = 10;
const HP_PER_HEART = DEFAULT_PLAYER_HP / HEART_SLOTS;

/** Renders HP as a 10-heart bar (floor per heart) plus numeric value. */
export function formatHpHearts(hp: number): string {
  const clamped = Math.max(0, Math.min(DEFAULT_PLAYER_HP, hp));
  const filled = Math.floor(clamped / HP_PER_HEART + 1e-9);
  const hearts = "❤️".repeat(filled) + "🖤".repeat(HEART_SLOTS - filled);
  const numeric = Number.isInteger(clamped)
    ? String(clamped)
    : clamped.toFixed(1);
  return `${hearts}\nHP: *${numeric}*`;
}

export class HpCommand implements CommandHandler {
  command = Commands.HP;
  description = "Show a player's HP";
  requiresCasino = true;

  constructor(private readonly userService: UserService = new UserService()) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/).slice(1);
    const targetToken = parts[0]?.toLowerCase();

    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    const targetJid =
      targetToken === "me" ? userSender : mentionedJid;

    if (!targetJid) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    const player = await this.userService.findOrCreatePlayer(
      groupSender,
      targetJid,
    );

    const regenNote =
      player.hpRegenUntil &&
      new Date(player.hpRegenUntil).getTime() > Date.now() &&
      player.hp < DEFAULT_PLAYER_HP
        ? "\nLa vida se regenera hasta el siguiente día."
        : "";

    await sendMessageToGroup(
      groupSender,
      `@${removeLidSuffix(targetJid)}\n${formatHpHearts(player.hp)}${regenNote}`,
      [targetJid],
    );
  }
}
