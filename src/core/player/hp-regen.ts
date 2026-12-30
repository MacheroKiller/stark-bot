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

/** HP a knocked-out player needs back before fighting again (30 %). */
export const COMBAT_READY_HP = Math.round(DEFAULT_PLAYER_HP * 0.3);

type HpState = {
  hp: number;
  hpRegenUntil?: Date | string | null;
  hpRegenFrom?: Date | string | null;
  hpRegenStartHp?: number | null;
};

/**
 * Whether the player may attack or be attacked. A player at 0 HP is out,
 * and stays out while regenerating until reaching {@link COMBAT_READY_HP}.
 * Other activities (fishing, casino, shop) do not check this.
 */
export function canFight(player: HpState, now: Date = new Date()): boolean {
  if (player.hp <= 0) return false;
  return (
    player.hp >= COMBAT_READY_HP || !isHpRegenerating(player.hpRegenUntil, now)
  );
}

/**
 * When regeneration alone brings the player back to {@link COMBAT_READY_HP},
 * or `null` if they can already fight or are not regenerating.
 */
export function combatReadyAt(
  player: HpState,
  now: Date = new Date(),
): Date | null {
  if (canFight(player, now) || !player.hpRegenUntil) return null;
  const until = new Date(player.hpRegenUntil);
  const from = player.hpRegenFrom ? new Date(player.hpRegenFrom) : now;
  const startHp =
    typeof player.hpRegenStartHp === "number"
      ? player.hpRegenStartHp
      : player.hp;
  if (startHp >= COMBAT_READY_HP) return now;
  const t = (COMBAT_READY_HP - startHp) / (DEFAULT_PLAYER_HP - startHp);
  return new Date(from.getTime() + (until.getTime() - from.getTime()) * t);
}

/** "2 h 15 min", "40 min" or "menos de 1 min". */
export function formatWait(ms: number): string {
  const minutes = Math.ceil(Math.max(0, ms) / 60_000);
  if (minutes < 1) return "menos de 1 min";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Spanish line saying when a knocked-out player can fight again. */
export function combatReadyNote(
  player: HpState,
  now: Date = new Date(),
): string {
  const at = combatReadyAt(player, now);
  const wait = at ? ` (en ~${formatWait(at.getTime() - now.getTime())})` : "";
  return `Vuelve a pelear con ${COMBAT_READY_HP} HP${wait}, o antes con \`/drink\`.`;
}
