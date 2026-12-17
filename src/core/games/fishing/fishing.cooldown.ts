/** Per-fisher cooldown (ms). */
export const FISHING_COOLDOWN_MS = 15_000;

function cooldownKey(groupJid: string, userJid: string): string {
  return `${groupJid}\0${userJid}`;
}

/**
 * In-memory per-group+user cooldown for `/fish`.
 */
export class FishingCooldown {
  private readonly lastFishAt = new Map<string, number>();

  remainingMs(
    groupJid: string,
    userJid: string,
    now = Date.now(),
  ): number {
    const last = this.lastFishAt.get(cooldownKey(groupJid, userJid));
    if (last == null) return 0;
    return Math.max(0, last + FISHING_COOLDOWN_MS - now);
  }

  tryAcquire(
    groupJid: string,
    userJid: string,
    now = Date.now(),
  ): boolean {
    if (this.remainingMs(groupJid, userJid, now) > 0) return false;
    this.lastFishAt.set(cooldownKey(groupJid, userJid), now);
    return true;
  }

  release(groupJid: string, userJid: string): void {
    this.lastFishAt.delete(cooldownKey(groupJid, userJid));
  }

  clear(): void {
    this.lastFishAt.clear();
  }
}

export const fishingCooldown = new FishingCooldown();
