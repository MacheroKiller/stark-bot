/**
 * Shop drugs with timed combat / economy buffs (2 minutes).
 * Stored in inventory.drugs; active effects live in {@link drugBuffs}.
 */

export type DrugEffect = "gain_x2" | "untouchable" | "attack_x5";

export interface Drug {
  id: string;
  name: string;
  effect: DrugEffect;
  price: number;
  description: string;
}

/** Active buff duration after `/drug`. */
export const DRUG_BUFF_DURATION_MS = 2 * 60 * 1000;

export const DRUGS: readonly Drug[] = [
  {
    id: "perico",
    name: "Perico",
    effect: "gain_x2",
    price: 200_000,
    description: "x2 ganancias (casino, payday, robos) por 2 min.",
  },
  {
    id: "tusi",
    name: "Tusi",
    effect: "untouchable",
    price: 500_000,
    description: "Inmune a ataques y a la venganza del casino por 2 min.",
  },
  {
    id: "popper",
    name: "Popper",
    effect: "attack_x5",
    price: 350_000,
    description: "x5 probabilidad de acierto al atacar por 2 min.",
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
  return price.toLocaleString("en-US");
}

export function formatDrugDuration(): string {
  return "2 min";
}
