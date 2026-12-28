/**
 * Body-part hit table for combat.
 * Base damage per hit, from finger (0.1) to heart (10 HP).
 * The attack engine scales it by the weapon's catalog position.
 */

import type { WeaponTier } from "./weapons.catalog";

export interface BodyPart {
  id: string;
  name: string;
  /** HP damage dealt when this part is hit. */
  damage: number;
  /** Relative weight for random selection (higher = more common). */
  weight: number;
}

export const BODY_PARTS: readonly BodyPart[] = [
  { id: "heart", name: "el corazón", damage: 10, weight: 2 },
  { id: "head", name: "la cabeza", damage: 7, weight: 5 },
  { id: "torso", name: "el torso", damage: 5, weight: 10 },
  { id: "arm", name: "el brazo", damage: 1, weight: 20 },
  { id: "leg", name: "la pierna", damage: 1, weight: 20 },
  { id: "hand", name: "la mano", damage: 0.5, weight: 18 },
  { id: "foot", name: "el pie", damage: 0.5, weight: 15 },
  { id: "finger", name: "un dedo", damage: 0.1, weight: 25 },
] as const;

/**
 * Pick a body part. With `tier`, junk weapons bias toward light hits
 * and elite weapons bias toward serious ones (heart still rare).
 */
export function pickBodyPart(
  rng: () => number = Math.random,
  tier?: WeaponTier,
): BodyPart {
  const severity = tier == null ? 0.5 : (tier - 1) / 9;

  let total = 0;
  const weighted = BODY_PARTS.map((part) => {
    const lowBias = 11 - part.damage;
    const highBias = part.damage;
    const bias = lowBias * (1 - severity) + highBias * severity;
    const weight = part.weight * bias;
    total += weight;
    return { part, weight };
  });

  let roll = rng() * total;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll < 0) return entry.part;
  }

  return BODY_PARTS[BODY_PARTS.length - 1]!;
}

/** Round HP to 1 decimal place. */
export function roundHp(hp: number): number {
  return Math.round(hp * 10) / 10;
}

export function clampHp(hp: number, max = 100): number {
  return roundHp(Math.max(0, Math.min(max, hp)));
}
