import { questionKey } from "./bottle.dedupe";

export type BottleSession = {
  participantJids: string[];
  /** Normalized keys of questions already used this game. */
  recentQuestionKeys: string[];
  /** Last pair from `/bottle flip` (for `/bottle next`). */
  lastPair: [string, string] | null;
  startedAt: number;
};

const sessions = new Map<string, BottleSession>();

const MAX_RECENT_KEYS = 80;

/** Returns the active bottle session for a group, or null. */
export function getBottleSession(groupJid: string): BottleSession | null {
  return sessions.get(groupJid) ?? null;
}

/**
 * Starts (or replaces) a bottle game with the given participants.
 * Dedupes JIDs while preserving order.
 */
export function startBottleSession(
  groupJid: string,
  participantJids: readonly string[],
  now = Date.now(),
): BottleSession {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const jid of participantJids) {
    if (!jid || seen.has(jid)) continue;
    seen.add(jid);
    unique.push(jid);
  }
  const session: BottleSession = {
    participantJids: unique,
    recentQuestionKeys: [],
    lastPair: null,
    startedAt: now,
  };
  sessions.set(groupJid, session);
  return session;
}

/** Ends the bottle game for a group. Returns true if one existed. */
export function stopBottleSession(groupJid: string): boolean {
  return sessions.delete(groupJid);
}

export function isBottleParticipant(
  session: BottleSession,
  userJid: string,
): boolean {
  return session.participantJids.includes(userJid);
}

/** Records a question so it is not reused. */
export function rememberBottleQuestion(
  session: BottleSession,
  text: string,
): void {
  const key = questionKey(text);
  if (!key || session.recentQuestionKeys.includes(key)) return;
  session.recentQuestionKeys.push(key);
  if (session.recentQuestionKeys.length > MAX_RECENT_KEYS) {
    session.recentQuestionKeys.splice(
      0,
      session.recentQuestionKeys.length - MAX_RECENT_KEYS,
    );
  }
}

/** Stores the last flipped pair for `/bottle next`. */
export function setBottleLastPair(
  session: BottleSession,
  pair: [string, string],
): void {
  session.lastPair = pair;
}

/** Adds JIDs that are not already in the session. */
export function addBottleParticipants(
  session: BottleSession,
  jids: readonly string[],
): { added: string[]; already: string[] } {
  const added: string[] = [];
  const already: string[] = [];
  const inSession = new Set(session.participantJids);
  const seenArg = new Set<string>();
  for (const jid of jids) {
    if (!jid || seenArg.has(jid)) continue;
    seenArg.add(jid);
    if (inSession.has(jid)) {
      already.push(jid);
      continue;
    }
    inSession.add(jid);
    session.participantJids.push(jid);
    added.push(jid);
  }
  return { added, already };
}

/**
 * Removes JIDs from the session. Clears `lastPair` if either member was kicked.
 */
export function removeBottleParticipants(
  session: BottleSession,
  jids: readonly string[],
): { removed: string[]; missing: string[] } {
  const toRemove = new Set(jids.filter(Boolean));
  const removed: string[] = [];
  const missing: string[] = [];

  for (const jid of toRemove) {
    if (session.participantJids.includes(jid)) removed.push(jid);
    else missing.push(jid);
  }

  if (removed.length === 0) return { removed, missing };

  session.participantJids = session.participantJids.filter(
    (jid) => !toRemove.has(jid),
  );

  if (
    session.lastPair &&
    (toRemove.has(session.lastPair[0]) || toRemove.has(session.lastPair[1]))
  ) {
    session.lastPair = null;
  }

  return { removed, missing };
}

/** Test helper: wipe all in-memory sessions. */
export function clearAllBottleSessions(): void {
  sessions.clear();
}
