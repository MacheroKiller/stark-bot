import { normalizeUserJid } from "../jid/jid";

export function getOwnerJids(): string[] {
  return (process.env.OWNER_WHATSAPP_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

/**
 * Other JIDs seen for an owner in the same message (LID ↔ phone). Owners may
 * be configured by LID while the sender is resolved to the phone JID, or the
 * reverse. Only owners are added, so the set stays tiny.
 */
const ownerAliases = new Set<string>();

function isConfiguredOwner(jid: string): boolean {
  const target = normalizeUserJid(jid);
  return getOwnerJids().some((id) => normalizeUserJid(id) === target);
}

export function isOwner(jid: string): boolean {
  if (!jid) return false;
  return isConfiguredOwner(jid) || ownerAliases.has(normalizeUserJid(jid));
}

/**
 * Given every JID one message carries for its sender, remembers them all as
 * owner aliases when any of them is a configured owner.
 */
export function rememberOwnerAliases(jids: (string | undefined)[]): void {
  const known = jids.filter((j): j is string => Boolean(j));
  if (!known.some(isConfiguredOwner)) return;
  for (const jid of known) ownerAliases.add(normalizeUserJid(jid));
}

/** Test helper. */
export function clearOwnerAliases(): void {
  ownerAliases.clear();
}
