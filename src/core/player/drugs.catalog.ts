/**
 * Shop drugs with timed combat / economy buffs.
 * Stored in inventory.drugs; active effects live in {@link drugBuffs}.
 */

import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

export type DrugEffect = "gain_x2" | "untouchable" | "attack_x5" | "keep_stake";

export interface Drug {
  id: string;
  name: string;
  effect: DrugEffect;
  price: number;
  /** How long `/drug` keeps this buff active. */
  durationMs: number;
  description: string;
}

/** Default buff length for the expensive drugs. */
export const DRUG_BUFF_DURATION_MS = 2 * 60 * 1000;

/** Chance Happy Brownies returns a lost casino stake. */
export const HAPPY_BROWNIE_STAKE_SAVE_CHANCE = 0.15;

/** Perico bonus on a gain, before the cap. */
export const PERICO_GAIN_BONUS_RATE = 0.5;
/** Maximum extra cash Perico can add to a single gain. */
export const PERICO_GAIN_BONUS_CAP = 10_000;
/** Extra hit chance from Popper, in absolute points. */
export const POPPER_HIT_BONUS = 0.25;
/** Popper cannot push hit chance above this. */
export const POPPER_HIT_CAP = 0.95;

export const DRUGS: readonly Drug[] = [
  {
    id: "perico",
    name: "Perico",
    effect: "gain_x2",
    price: 5_000,
    durationMs: DRUG_BUFF_DURATION_MS,
    description:
      "+50% de ganancias (casino, payday, robos) por 2 min. Bono máximo 10,000.",
  },
  {
    id: "tusi",
    name: "Tusi",
    effect: "untouchable",
    price: 4_000,
    durationMs: DRUG_BUFF_DURATION_MS,
    description: "Inmune a ataques y venganza del casino por 2 min.",
  },
  {
    id: "popper",
    name: "Popper",
    effect: "attack_x5",
    price: 3_000,
    durationMs: DRUG_BUFF_DURATION_MS,
    description: "+25 puntos de acierto al atacar por 2 min. Tope 95%.",
  },
  {
    id: "happy-brownies",
    name: "Happy Brownies",
    effect: "keep_stake",
    price: 500,
    durationMs: 60_000,
    description: "15% de chance de conservar la apuesta si pierdes. 1 min.",
  },
] as const;

export function getDrugById(id: string): Drug | undefined {
  return DRUGS.find((drug) => drug.id === id);
}

/** 1-based shop index. */
export function getDrugByIndex(index: number): Drug | undefined {
  if (!Number.isInteger(index) || index < 1) return undefined;
  return DRUGS[index - 1];
}

export function formatDrugPrice(price: number): string {
  return formatCopCurrency(price);
}

export function formatDrugDuration(durationMs: number): string {
  const minutes = durationMs / 60_000;
  return minutes === 1 ? "1 min" : `${minutes} min`;
}
