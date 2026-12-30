import { DEFAULT_PLAYER_HP } from "../../database/interfaces/player-profile.interface";
import { startOfDayInBogota } from "../../database/services/WalletService/wallet.service";
import { clampHp } from "./body-parts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of the next calendar day in America/Bogota. */
export function nextDayStartInBogota(now: Date): Date {
  return new Date(startOfDayInBogota(now).getTime() + DAY_MS);
}

export function isHpRegenerating(
  regenUntil: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!regenUntil) return false;
  return new Date(regenUntil).getTime() > now.getTime();
}

/**
 * Linear HP recovery from `startHp` at `from` to full HP at `until`.
 * Reaches {@link DEFAULT_PLAYER_HP} when `now` is at or after `until`.
 */
export function regeneratedHp(
  startHp: number,
  from: Date,
  until: Date,
  now: Date,
): number {
  if (now.getTime() >= until.getTime()) return DEFAULT_PLAYER_HP;
  const span = until.getTime() - from.getTime();
  if (span <= 0) return DEFAULT_PLAYER_HP;
  const t = Math.max(0, Math.min(1, (now.getTime() - from.getTime()) / span));
  return clampHp(startHp + (DEFAULT_PLAYER_HP - startHp) * t);
}
