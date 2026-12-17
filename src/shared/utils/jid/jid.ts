import type { proto } from "baileys";

export const isGroupJid = (jid: string) => jid.includes("@g.us");
export const isUserJid = (jid: string) => jid.includes("@s.whatsapp.net");

export function extractChatJid(msg: proto.IWebMessageInfo): string {
  return msg?.key?.remoteJid ?? msg?.key?.participant ?? "unknown";
}

export function extractSenderJid(
  msg: proto.IWebMessageInfo,
): string | undefined {
  return msg?.key?.participant || msg?.key?.remoteJid || undefined;
}

/**
 * Elimina todos los JIDs que terminan en @lid.
 */
export function removeLidSuffix(jid: string): string {
  return jid.replace(/@lid$/, "");
}

/**
 * Canonical user JID: lower-case, device suffix removed
 * (`573001112233:12@s.whatsapp.net` → `573001112233@s.whatsapp.net`).
 * Works for phone-number JIDs and LIDs alike.
 */
export function normalizeUserJid(jid: string): string {
  const trimmed = jid.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at < 0) return trimmed;
  const user = trimmed.slice(0, at).split(":")[0] ?? "";
  const server = trimmed.slice(at + 1);
  return `${user}@${server === "c.us" ? "s.whatsapp.net" : server}`;
}

/** The part before "@" (and before any ":device"). */
export function jidUser(jid: string): string {
  return normalizeUserJid(jid).split("@")[0] ?? "";
}

export const isLidJid = (jid: string) => jid.endsWith("@lid");
export const isPhoneJid = (jid: string) =>
  jid.endsWith("@s.whatsapp.net") || jid.endsWith("@c.us");

/** `+573001112233` for a phone JID; undefined for LIDs and groups. */
export function phoneFromJid(jid: string): string | undefined {
  if (!isPhoneJid(jid)) return undefined;
  const digits = jidUser(jid);
  return /^\d{6,16}$/.test(digits) ? `+${digits}` : undefined;
}
