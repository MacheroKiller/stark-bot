import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import {
  type DrugBuffTracker,
  drugBuffs as defaultDrugBuffs,
} from "../player/drug-buffs";

import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

/** Consecutive wins required before the house can strike. */
export const CASINO_REVENGE_MIN_STREAK = 5;

/** Steal between 1% and 30% of the player's balance. */
export const CASINO_REVENGE_STEAL_MIN_PCT = 1;
export const CASINO_REVENGE_STEAL_MAX_PCT = 30;

function streakKey(groupJid: string, userJid: string): string {
  const user = userJid.replace(/:\d+(?=@)/, "");
  return `${groupJid}\0${user}`;
}

/**
 * Chance the casino strikes after a win, given current streak (post-increment).
 * Below {@link CASINO_REVENGE_MIN_STREAK}: 0%. Caps below 100%.
 */
export function revengeChance(streak: number): number {
  if (streak < CASINO_REVENGE_MIN_STREAK) return 0;
  // streak 5 → 20%, 6 → 30%, … capped at 70%
  return Math.min(0.7, 0.1 * (streak - 3));
}

export function rollStealPercent(rng: () => number = Math.random): number {
  const span =
    CASINO_REVENGE_STEAL_MAX_PCT - CASINO_REVENGE_STEAL_MIN_PCT + 1;
  return (
    CASINO_REVENGE_STEAL_MIN_PCT + Math.floor(rng() * span)
  );
}

export function computeRevengeSteal(
  balance: number,
  percent: number,
): number {
  if (!Number.isFinite(balance) || balance <= 0) return 0;
  if (!Number.isInteger(percent) || percent < 1) return 0;
  const raw = Math.floor((balance * percent) / 100);
  if (raw < 1) return 1;
  return Math.min(raw, balance);
}

/**
 * In-memory consecutive casino win streaks per group+user.
 */
export class CasinoWinStreak {
  private readonly streaks = new Map<string, number>();

  get(groupJid: string, userJid: string): number {
    return this.streaks.get(streakKey(groupJid, userJid)) ?? 0;
  }

  /** Record a win and return the new streak length. */
  recordWin(groupJid: string, userJid: string): number {
    const next = this.get(groupJid, userJid) + 1;
    this.streaks.set(streakKey(groupJid, userJid), next);
    return next;
  }

  recordLoss(groupJid: string, userJid: string): void {
    this.streaks.delete(streakKey(groupJid, userJid));
  }

  reset(groupJid: string, userJid: string): void {
    this.streaks.delete(streakKey(groupJid, userJid));
  }

  clearGroup(groupJid: string): void {
    const prefix = `${groupJid}\0`;
    for (const key of this.streaks.keys()) {
      if (key.startsWith(prefix)) this.streaks.delete(key);
    }
  }

  clear(): void {
    this.streaks.clear();
  }
}

export const casinoWinStreak = new CasinoWinStreak();

export type CasinoRevengeResult = {
  streak: number;
  percent: number;
  stolen: number;
  balanceAfter: number;
};

/**
 * After a casino win: bump streak; maybe steal 1–30% back to the house.
 * Resets streak when revenge hits.
 */
export async function maybeCasinoRevenge(params: {
  groupJid: string;
  userJid: string;
  walletService?: WalletService;
  casinoBankService?: CasinoBankService;
  streakTracker?: CasinoWinStreak;
  buffTracker?: DrugBuffTracker;
  rng?: () => number;
}): Promise<CasinoRevengeResult | null> {
  const walletService = params.walletService ?? new WalletService();
  const casinoBankService =
    params.casinoBankService ?? new CasinoBankService();
  const streakTracker = params.streakTracker ?? casinoWinStreak;
  const buffTracker = params.buffTracker ?? defaultDrugBuffs;
  const rng = params.rng ?? Math.random;

  const streak = streakTracker.recordWin(params.groupJid, params.userJid);

  if (buffTracker.has(params.groupJid, params.userJid, "untouchable")) {
    return null;
  }

  const chance = revengeChance(streak);
  if (chance <= 0 || rng() >= chance) {
    return null;
  }

  const wallet = await walletService.findOrCreate(
    params.groupJid,
    params.userJid,
  );
  const percent = rollStealPercent(rng);
  const stolen = computeRevengeSteal(wallet.balance, percent);
  if (stolen <= 0) {
    streakTracker.reset(params.groupJid, params.userJid);
    return null;
  }

  const debited = await walletService.debit(
    params.groupJid,
    params.userJid,
    stolen,
  );
  if (!debited) {
    return null;
  }

  await casinoBankService.deposit(stolen);
  streakTracker.reset(params.groupJid, params.userJid);

  return {
    streak,
    percent,
    stolen,
    balanceAfter: debited.balance,
  };
}

export function formatCasinoRevengeLine(
  revenge: CasinoRevengeResult,
): string {
  return (
    `🏦 *El casino se cansó de tu racha (${revenge.streak})!* ` +
    `Te quitó *${revenge.percent}%* (*${formatCopCurrency(revenge.stolen)}*). ` +
    `Balance: *${formatCopCurrency(revenge.balanceAfter)}*`
  );
}
