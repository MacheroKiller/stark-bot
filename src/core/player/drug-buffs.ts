import {
  DRUG_BUFF_DURATION_MS,
  HAPPY_BROWNIE_STAKE_SAVE_CHANCE,
  type DrugEffect,
} from "./drugs.catalog";

function buffKey(groupJid: string, userJid: string): string {
  return `${groupJid}\0${userJid}`;
}

/**
 * In-memory timed drug buffs per group+user.
 * Effects expire after {@link DRUG_BUFF_DURATION_MS}.
 */
export class DrugBuffTracker {
  /** key → effect → expiresAt (epoch ms) */
  private readonly buffs = new Map<string, Map<DrugEffect, number>>();

  activate(
    groupJid: string,
    userJid: string,
    effect: DrugEffect,
    durationMs: number = DRUG_BUFF_DURATION_MS,
    now: number = Date.now(),
  ): number {
    const key = buffKey(groupJid, userJid);
    let userBuffs = this.buffs.get(key);
    if (!userBuffs) {
      userBuffs = new Map();
      this.buffs.set(key, userBuffs);
    }
    const expiresAt = now + durationMs;
    userBuffs.set(effect, expiresAt);
    return expiresAt;
  }

  has(
    groupJid: string,
    userJid: string,
    effect: DrugEffect,
    now: number = Date.now(),
  ): boolean {
    return this.remainingMs(groupJid, userJid, effect, now) > 0;
  }

  remainingMs(
    groupJid: string,
    userJid: string,
    effect: DrugEffect,
    now: number = Date.now(),
  ): number {
    const userBuffs = this.buffs.get(buffKey(groupJid, userJid));
    if (!userBuffs) return 0;
    const expiresAt = userBuffs.get(effect);
    if (expiresAt == null) return 0;
    const left = expiresAt - now;
    if (left <= 0) {
      userBuffs.delete(effect);
      if (userBuffs.size === 0) this.buffs.delete(buffKey(groupJid, userJid));
      return 0;
    }
    return left;
  }

  clear(): void {
    this.buffs.clear();
  }
}

export const drugBuffs = new DrugBuffTracker();

/** Doubles positive gains when Perico is active. */
export function applyGainMultiplier(
  amount: number,
  pericoActive: boolean,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return amount;
  return pericoActive ? amount * 2 : amount;
}

/**
 * Happy Brownies: tiny chance to keep a lost casino stake.
 * No buff, or a missed roll, means the stake stays lost.
 */
export function lostStakeSaved(
  groupJid: string,
  userJid: string,
  rng: () => number = Math.random,
): boolean {
  if (!drugBuffs.has(groupJid, userJid, "keep_stake")) return false;
  return rng() < HAPPY_BROWNIE_STAKE_SAVE_CHANCE;
}

/** Multiplies hit chance by 5 (capped at 100%) when Popper is active. */
export function applyAttackHitMultiplier(
  hitSuccess: number,
  popperActive: boolean,
): number {
  if (!popperActive) return hitSuccess;
  return Math.min(1, hitSuccess * 5);
}
