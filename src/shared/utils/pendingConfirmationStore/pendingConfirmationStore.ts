interface PendingEntry<T> {
  data: T;
  expiresAt: number;
}

const store = new Map<string, PendingEntry<unknown>>();

/**
 * Drops every expired entry. Expired entries are otherwise only removed when
 * read, so one that is never read again (e.g. `/sticker` with no image after
 * it) would stay in memory until restart.
 */
function sweepExpired(now: number) {
  for (const [key, entry] of store) {
    if (now > entry.expiresAt) store.delete(key);
  }
}

export function setPendingConfirmation<T>(key: string, data: T, ttlMs: number) {
  const now = Date.now();
  sweepExpired(now);
  store.set(key, { data, expiresAt: now + ttlMs });
}

/** Number of stored entries, expired ones included (for tests/diagnostics). */
export function pendingConfirmationCount(): number {
  return store.size;
}

export function getPendingConfirmation<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }

  return entry.data as T;
}

export function clearPendingConfirmation(key: string) {
  store.delete(key);
}

/** Live entries whose key starts with `prefix`. Expired ones are dropped. */
export function listPendingConfirmations<T>(
  prefix: string,
): { key: string; data: T }[] {
  const now = Date.now();
  const matches: { key: string; data: T }[] = [];
  for (const [key, entry] of store) {
    if (!key.startsWith(prefix)) continue;
    if (now > entry.expiresAt) {
      store.delete(key);
      continue;
    }
    matches.push({ key, data: entry.data as T });
  }
  return matches;
}
