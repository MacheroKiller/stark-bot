import { TtlCache } from "../cache/ttl-cache";
import { isLidJid, isPhoneJid, normalizeUserJid } from "./jid";

/**
 * In-memory LID ↔ phone JID pairs, learned from message keys, group
 * participants and the Baileys mapping store. The phone JID is the canonical
 * id for persistence; an unmapped LID is its own canonical id.
 */
const CACHE_OPTS = { ttlMs: 7 * 24 * 60 * 60_000, maxEntries: 50_000 };
const phoneByLid = new TtlCache<string, string>(CACHE_OPTS);
const lidByPhone = new TtlCache<string, string>(CACHE_OPTS);

/** A participant as Baileys reports it (events and group metadata). */
export interface ParticipantIds {
  id: string;
  phoneNumber?: string | null;
  lid?: string | null;
}

/** Stores the pair when one id is a LID and the other a phone JID. */
export function learnIdentity(
  a: string | null | undefined,
  b: string | null | undefined,
): void {
  if (!a || !b) return;
  const first = normalizeUserJid(a);
  const second = normalizeUserJid(b);
  const [lid, phone] = isLidJid(first) ? [first, second] : [second, first];
  if (!isLidJid(lid) || !isPhoneJid(phone)) return;
  phoneByLid.set(lid, phone);
  lidByPhone.set(phone, lid);
}

/** Phone JID when known, else the normalized input. */
export function canonicalUserJid(jid: string): string {
  const id = normalizeUserJid(jid);
  return phoneByLid.get(id) ?? id;
}

/** The same person's other id (LID for a phone JID and vice versa). */
export function aliasOfJid(jid: string): string | undefined {
  const id = normalizeUserJid(jid);
  return isLidJid(id) ? phoneByLid.get(id) : lidByPhone.get(id);
}

/** Learns the participant's ids and returns the canonical one. */
export function participantJid(participant: ParticipantIds): string {
  learnIdentity(participant.id, participant.phoneNumber);
  learnIdentity(participant.id, participant.lid);
  return canonicalUserJid(participant.id);
}

/** Test helper. */
export function clearIdentityMap(): void {
  phoneByLid.clear();
  lidByPhone.clear();
}
