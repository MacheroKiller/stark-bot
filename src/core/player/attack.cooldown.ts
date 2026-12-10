/** Per-attacker cooldown (ms). */
export const ATTACK_COOLDOWN_MS = 15_000;

function cooldownKey(groupJid: string, userJid: string): string {
  return `${groupJid}\0${userJid}`;
}

/**
 * In-memory per-group+user cooldown for attacks.
 */
export class AttackCooldown {
  private readonly lastAttackAt = new Map<string, number>();

  remainingMs(
    groupJid: string,
    userJid: string,
    now = Date.now(),
  ): number {
    const last = this.lastAttackAt.get(cooldownKey(groupJid, userJid));
    if (last == null) return 0;
    return Math.max(0, last + ATTACK_COOLDOWN_MS - now);
  }

  tryAcquire(
    groupJid: string,
    userJid: string,
    now = Date.now(),
  ): boolean {
    if (this.remainingMs(groupJid, userJid, now) > 0) return false;
    this.lastAttackAt.set(cooldownKey(groupJid, userJid), now);
    return true;
  }

  release(groupJid: string, userJid: string): void {
    this.lastAttackAt.delete(cooldownKey(groupJid, userJid));
  }

  clearGroup(groupJid: string): void {
    const prefix = `${groupJid}\0`;
    for (const key of this.lastAttackAt.keys()) {
      if (key.startsWith(prefix)) this.lastAttackAt.delete(key);
    }
  }

  clear(): void {
    this.lastAttackAt.clear();
  }
}

export const attackCooldown = new AttackCooldown();
