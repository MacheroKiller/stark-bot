import { nextDayStartInBogota } from "../../../core/player/hp-regen";

/** `$unset` that ends a knockout regeneration. */
export const CLEAR_HP_REGEN = {
  hpRegenUntil: "" as const,
  hpRegenFrom: "" as const,
  hpRegenStartHp: "" as const,
};

/** Knocks the player out: 0 HP, regenerating until the next Bogota day. */
export function knockoutUpdate(now: Date) {
  return {
    $set: {
      hp: 0,
      hpRegenFrom: now,
      hpRegenUntil: nextDayStartInBogota(now),
      hpRegenStartHp: 0,
    },
  };
}
