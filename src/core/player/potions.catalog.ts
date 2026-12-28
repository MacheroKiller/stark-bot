/**
 * Shop liquors that heal HP. Kept separate from the weapon hand slot.
 */

import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

export interface Potion {
  id: string;
  name: string;
  /** HP restored when consumed. */
  heal: number;
  price: number;
  description: string;
}

/** Ordered weakest to strongest; cost per HP drops with each step. */
export const POTIONS: readonly Potion[] = [
  {
    id: "jugo-hit",
    name: "Jugo Hit",
    heal: 5,
    price: 3_500,
    description: "Un trago rápido. Recupera medio corazón.",
  },
  {
    id: "ron-medellin",
    name: "Ron Medellín",
    heal: 10,
    price: 6_500,
    description: "Endulza el golpe. Recupera un corazón.",
  },
  {
    id: "aguardiente-antioqueno",
    name: "Aguardiente Antioqueño",
    heal: 25,
    price: 15_000,
    description: "Pega fuerte. Recupera dos corazones y medio.",
  },
  {
    id: "whisky-buchanans",
    name: "Whisky Buchanan's",
    heal: 50,
    price: 27_500,
    description: "Dosis de lujo. Recupera cinco corazones.",
  },
  {
    id: "smirnoff-tamarindo",
    name: "Smirnoff de tamarindo",
    heal: 100,
    price: 50_000,
    description: "La más cara. Recupera la vida completa.",
  },
] as const;

export function getPotionById(id: string): Potion | undefined {
  return POTIONS.find((potion) => potion.id === id);
}

/** 1-based shop index. */
export function getPotionByIndex(index: number): Potion | undefined {
  if (!Number.isInteger(index) || index < 1) return undefined;
  return POTIONS[index - 1];
}

export function formatPotionPrice(price: number): string {
  return formatCopCurrency(price);
}

export function formatPotionHeal(heal: number): string {
  if (heal >= 100) return "100 HP (vida completa)";
  const hearts = heal / 10;
  if (Number.isInteger(hearts) && hearts >= 1) {
    return `${heal} HP (${hearts} ${hearts === 1 ? "corazón" : "corazones"})`;
  }
  if (hearts > 0) {
    const label = hearts === 0.5 ? "medio corazón" : `${hearts} corazones`;
    return `${heal} HP (${label})`;
  }
  return `${heal} HP`;
}
