import type { proto } from "baileys";

export const isGroupJid = (jid: string) => jid.includes("@g.us");
export const isUserJid = (jid: string) => jid.includes("@s.whatsapp.net");

export function extractChatJid(msg: proto.IWebMessageInfo): string {
  return msg?.key?.remoteJid ?? msg?.key?.participant ?? "unknown";
}

/** Baileys may attach the phone JID alongside a LID on the same key. */
export function messageSenderAlt(
  msg: proto.IWebMessageInfo,
): string | undefined {
  const key = msg?.key as
    | { participantAlt?: string; remoteJidAlt?: string }
    | undefined;
  return key?.participantAlt || key?.remoteJidAlt || undefined;
}

/**
 * Prefer a phone JID over a LID so inventory/wallets stay on one document
 * across reconnects (Baileys often flips LID ↔ PN).
 */
export function preferStableUserJid(
  primary: string,
  alt?: string,
): string {
  const main = normalizeUserJid(primary);
  if (!alt) return main;
  const other = normalizeUserJid(alt);
  if (isLidJid(main) && isPhoneJid(other)) return other;
  return main;
}

export function extractSenderJid(
  msg: proto.IWebMessageInfo,
): string | undefined {
  const primary = msg?.key?.participant || msg?.key?.remoteJid || undefined;
  if (!primary) return undefined;
  return preferStableUserJid(primary, messageSenderAlt(msg));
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

/**
 * Bare id for `@mention` text in chat (`@57300…`), not the full JID.
 * Keeps the historical name; strips `@lid` / `@s.whatsapp.net` / etc.
 */
export function removeLidSuffix(jid: string): string {
  return jidUser(jid);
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
