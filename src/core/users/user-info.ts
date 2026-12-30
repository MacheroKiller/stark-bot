import type { proto } from "baileys";
import { DEFAULT_PLAYER_HP } from "../../database/interfaces/player-profile.interface";
import type { User } from "../../database/interfaces/user.interface";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

/**
 * Who `/id` is about: the first mention, else the author of the replied
 * message, else the sender.
 */
export function resolveIdTarget(
  msgObj: proto.IWebMessageInfo | undefined,
  senderJid: string,
): string {
  const context = msgObj?.message?.extendedTextMessage?.contextInfo;
  return context?.mentionedJid?.[0] || context?.participant || senderJid;
}

export interface UserInfo {
  /** Phone JID when known (the one to copy into OWNER_WHATSAPP_IDS). */
  jid: string;
  /** The LID the user was mentioned by, when it maps to `jid`. */
  lid?: string;
  groupName: string;
  isOwner: boolean;
  user: User | null;
  /** 1-based message ranking position, when the user has a record. */
  position?: number;
  balance?: number;
  /** Current HP; players who never played are at full HP. */
  hp?: number;
  muted: boolean;
  mimicked: boolean;
}

function roleLabel(info: UserInfo): string {
  if (info.isOwner) return "owner del bot";
  if (info.user?.isAdmin) return "admin";
  return "miembro";
}

export function formatUserInfo(info: UserInfo): string {
  const [userPart, server] = info.jid.split("@");
  const lines = [
    "🪪 *Info de usuario*",
    `Grupo: ${info.groupName}`,
    "",
    `JID: ${info.jid}`,
  ];
  if (server === "s.whatsapp.net") lines.push(`Número: +${userPart}`);
  if (server === "lid") lines.push("Número: oculto (LID)");
  if (info.lid && info.lid !== info.jid) lines.push(`LID: ${info.lid}`);

  lines.push(`Rol: ${roleLabel(info)}`);

  if (!info.user) {
    lines.push("", "Sin registro en este grupo (todavía no escribió).");
  } else {
    lines.push(
      `Mensajes: ${info.user.totalMessagesSent ?? 0}` +
        (info.position ? ` (puesto #${info.position})` : ""),
      `HP: ${info.hp ?? DEFAULT_PLAYER_HP}`,
    );
  }
  if (info.balance !== undefined) {
    lines.push(`Saldo: ${formatCopCurrency(info.balance)}`);
  }

  lines.push(
    `Silenciado (/mute): ${info.muted ? "sí" : "no"}`,
    `Imitado (/mimic): ${info.mimicked ? "sí" : "no"}`,
  );
  return lines.join("\n");
}
