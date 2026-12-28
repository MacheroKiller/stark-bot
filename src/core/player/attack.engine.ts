import { pickBodyPart, roundHp, type BodyPart } from "./body-parts";
import type { WeaponTier } from "./weapons.catalog";

export type AttackOdds = {
  hitSuccess: number;
  moneySteal: number;
  hpDamage: number;
  /** Scales body-part base damage: 1x on the first weapon, 10x on the last. */
  damageMultiplier: number;
  /** Fraction of victim balance stolen on money success (0–1). */
  stealFraction: number;
};

const WEAPON_COUNT = 100;

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** Odds from catalog position 0–99, so each later weapon is slightly better. */
export function getAttackOddsForIndex(index: number): AttackOdds {
  const clamped = Math.max(0, Math.min(WEAPON_COUNT - 1, index));
  const t = clamped / (WEAPON_COUNT - 1);
  return {
    hitSuccess: lerp(0.35, 0.8, t),
    moneySteal: lerp(0.3, 0.7, t),
    hpDamage: 1,
    damageMultiplier: 10 ** t,
    stealFraction: lerp(0.02, 0.12, t),
  };
}

/** Fallback when only a tier is known: last weapon of that tier. */
export function getAttackOdds(tier: WeaponTier): AttackOdds {
  return getAttackOddsForIndex(tier * 10 - 1);
}

export type CounterOutcome =
  | { happened: false; reason: "unarmed" | "failed" }
  | {
      happened: true;
      counterPart: BodyPart;
      counterDamage: number;
    };

export type HitOutcome =
  | {
      kind: "miss";
      counter: CounterOutcome;
    }
  | {
      kind: "hit";
      stoleMoney: boolean;
      stealAmount: number;
      dealtHp: boolean;
      hitPart: BodyPart | null;
      hitDamage: number;
    };

function roll(chance: number, rng: () => number): boolean {
  return rng() < chance;
}

/**
 * Compute steal amount from victim balance.
 * Returns 0 if victim has nothing; otherwise at least 1 when fraction would round to 0.
 */
export function computeStealAmount(
  victimBalance: number,
  stealFraction: number,
): number {
  if (!Number.isFinite(victimBalance) || victimBalance <= 0) return 0;
  const raw = Math.floor(victimBalance * stealFraction);
  if (raw < 1) return 1;
  return Math.min(raw, victimBalance);
}

export type ResolveAttackInput = {
  attackerTier: WeaponTier;
  /** Catalog index 0–99. Falls back to the last weapon of `attackerTier`. */
  attackerIndex?: number;
  victimBalance: number;
  /** Defender weapon tier; `null` means unarmed — cannot counter. */
  defenderTier: WeaponTier | null;
  defenderIndex?: number | null;
  /** Extra hit chance in absolute points (Popper: 0.25). */
  hitSuccessBonus?: number;
  /** Upper bound for hit chance. Popper uses 0.95. */
  hitSuccessCap?: number;
  rng?: () => number;
};

function oddsFor(index: number | undefined, tier: WeaponTier): AttackOdds {
  if (index != null && index >= 0) return getAttackOddsForIndex(index);
  return getAttackOdds(tier);
}

function scaledDamage(part: BodyPart, odds: AttackOdds): number {
  return roundHp(part.damage * odds.damageMultiplier);
}

function resolveCounter(
  defenderTier: WeaponTier | null,
  defenderIndex: number | null | undefined,
  rng: () => number,
): CounterOutcome {
  if (defenderTier == null) {
    return { happened: false, reason: "unarmed" };
  }

  const counterOdds = oddsFor(defenderIndex ?? undefined, defenderTier);
  if (!roll(counterOdds.hitSuccess / 2, rng)) {
    return { happened: false, reason: "failed" };
  }

  const counterPart = pickBodyPart(rng, defenderTier);
  return {
    happened: true,
    counterPart,
    counterDamage: scaledDamage(counterPart, counterOdds),
  };
}

export function resolveAttack(input: ResolveAttackInput): HitOutcome {
  const rng = input.rng ?? Math.random;
  const odds = oddsFor(input.attackerIndex, input.attackerTier);
  const bonus = input.hitSuccessBonus ?? 0;
  const cap = input.hitSuccessCap ?? 1;
  const hitChance = Math.min(cap, odds.hitSuccess + bonus);

  if (!roll(hitChance, rng)) {
    return {
      kind: "miss",
      counter: resolveCounter(input.defenderTier, input.defenderIndex, rng),
    };
  }

  const stoleMoney = roll(odds.moneySteal, rng);
  const stealAmount = stoleMoney
    ? computeStealAmount(input.victimBalance, odds.stealFraction)
    : 0;

  const hitPart = pickBodyPart(rng, input.attackerTier);

  return {
    kind: "hit",
    stoleMoney: stoleMoney && stealAmount > 0,
    stealAmount: stoleMoney && stealAmount > 0 ? stealAmount : 0,
    dealtHp: true,
    hitPart,
    hitDamage: scaledDamage(hitPart, odds),
  };
}
