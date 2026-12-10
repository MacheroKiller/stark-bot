/** Per-player flip cooldown (ms). */
export const COINFLIP_COOLDOWN_MS = 15_000;

function cooldownKey(groupJid: string, userJid: string): string {
  return `${groupJid}\0${userJid}`;
}

/**
 * In-memory per-group+user cooldown for Coinflip.
 * Survives only for the bot process lifetime (same as table machines).
 */
export class CoinflipCooldown {
  private readonly lastFlipAt = new Map<string, number>();

  /** Milliseconds until the user may flip again; 0 if ready. */
  remainingMs(
    groupJid: string,
    userJid: string,
    now = Date.now(),
  ): number {
    const last = this.lastFlipAt.get(cooldownKey(groupJid, userJid));
    if (last == null) return 0;
    return Math.max(0, last + COINFLIP_COOLDOWN_MS - now);
  }

  /**
   * Marks a flip if the cooldown has elapsed.
   * Returns false when still cooling down (does not update the timestamp).
   */
  tryAcquire(
    groupJid: string,
    userJid: string,
    now = Date.now(),
  ): boolean {
    if (this.remainingMs(groupJid, userJid, now) > 0) return false;
    this.lastFlipAt.set(cooldownKey(groupJid, userJid), now);
    return true;
  }

  /** Undo a tryAcquire (e.g. after a failed debit so the player is not locked out). */
  release(groupJid: string, userJid: string): void {
    this.lastFlipAt.delete(cooldownKey(groupJid, userJid));
  }

  clearGroup(groupJid: string): void {
    const prefix = `${groupJid}\0`;
    for (const key of this.lastFlipAt.keys()) {
      if (key.startsWith(prefix)) this.lastFlipAt.delete(key);
    }
  }

  /** Test helper — clear all tracked cooldowns. */
  clear(): void {
    this.lastFlipAt.clear();
  }
}

/** Shared singleton — one cooldown map for the whole bot. */
export const coinflipCooldown = new CoinflipCooldown();
