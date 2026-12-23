import { aliasOfJid } from "../jid/identity-map";
import { normalizeUserJid } from "../jid/jid";

export function getOwnerJids(): string[] {
  return (process.env.OWNER_WHATSAPP_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

/** Matches by phone JID or LID, whichever form the env var or WhatsApp uses. */
export function isOwner(jid: string): boolean {
  const ids = [normalizeUserJid(jid), aliasOfJid(jid)];
  return getOwnerJids().some((owner) => ids.includes(normalizeUserJid(owner)));
}
