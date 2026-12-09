import { pickBodyPart, type BodyPart } from "./body-parts";
import type { WeaponTier } from "./weapons.catalog";

export type AttackOdds = {
  hitSuccess: number;
  moneySteal: number;
  hpDamage: number;
  /** Fraction of victim balance stolen on money success (0–1). */
  stealFraction: number;
};

const ODDS_BY_TIER: Record<WeaponTier, AttackOdds> = {
  1: { hitSuccess: 0.08, moneySteal: 0.05, hpDamage: 0.05, stealFraction: 0.01 },
  2: { hitSuccess: 0.15, moneySteal: 0.1, hpDamage: 0.1, stealFraction: 0.025 },
  3: { hitSuccess: 0.22, moneySteal: 0.15, hpDamage: 0.15, stealFraction: 0.04 },
  4: { hitSuccess: 0.3, moneySteal: 0.22, hpDamage: 0.22, stealFraction: 0.055 },
  5: { hitSuccess: 0.4, moneySteal: 0.3, hpDamage: 0.3, stealFraction: 0.07 },
  6: { hitSuccess: 0.5, moneySteal: 0.38, hpDamage: 0.38, stealFraction: 0.085 },
  7: { hitSuccess: 0.6, moneySteal: 0.48, hpDamage: 0.48, stealFraction: 0.1 },
  8: { hitSuccess: 0.7, moneySteal: 0.58, hpDamage: 0.58, stealFraction: 0.12 },
  9: { hitSuccess: 0.8, moneySteal: 0.68, hpDamage: 0.68, stealFraction: 0.135 },
  10: { hitSuccess: 0.9, moneySteal: 0.78, hpDamage: 0.78, stealFraction: 0.15 },
};

export function getAttackOdds(tier: WeaponTier): AttackOdds {
  return ODDS_BY_TIER[tier];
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
  victimBalance: number;
  /** Defender weapon tier; `null` means unarmed — cannot counter. */
  defenderTier: WeaponTier | null;
  /** Multiplier for hit success (e.g. Popper ×5). Capped at 1.0. */
  hitSuccessMultiplier?: number;
  rng?: () => number;
};

function resolveCounter(
  defenderTier: WeaponTier | null,
  rng: () => number,
): CounterOutcome {
  if (defenderTier == null) {
    return { happened: false, reason: "unarmed" };
  }

  const counterOdds = getAttackOdds(defenderTier);
  if (!roll(counterOdds.hitSuccess, rng)) {
    return { happened: false, reason: "failed" };
  }

  const counterPart = pickBodyPart(rng, defenderTier);
  return {
    happened: true,
    counterPart,
    counterDamage: counterPart.damage,
  };
}

export function resolveAttack(input: ResolveAttackInput): HitOutcome {
  const rng = input.rng ?? Math.random;
  const odds = getAttackOdds(input.attackerTier);
  const mult = input.hitSuccessMultiplier ?? 1;
  const hitChance = Math.min(1, odds.hitSuccess * mult);

  if (!roll(hitChance, rng)) {
    return {
      kind: "miss",
      counter: resolveCounter(input.defenderTier, rng),
    };
  }

  const stoleMoney = roll(odds.moneySteal, rng);
  const stealAmount = stoleMoney
    ? computeStealAmount(input.victimBalance, odds.stealFraction)
    : 0;

  const dealtHp = roll(odds.hpDamage, rng);
  const hitPart = dealtHp
    ? pickBodyPart(rng, input.attackerTier)
    : null;

  return {
    kind: "hit",
    stoleMoney: stoleMoney && stealAmount > 0,
    stealAmount: stoleMoney && stealAmount > 0 ? stealAmount : 0,
    dealtHp,
    hitPart,
    hitDamage: hitPart?.damage ?? 0,
  };
}
