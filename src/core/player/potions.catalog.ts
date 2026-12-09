/**
 * Shop liquors that heal HP. Kept separate from the weapon hand slot.
 */

export interface Potion {
  id: string;
  name: string;
  /** HP restored when consumed. */
  heal: number;
  price: number;
  description: string;
}

export const POTIONS: readonly Potion[] = [
  {
    id: "jugo-hit",
    name: "Jugo Hit",
    heal: 0.1,
    price: 500,
    description: "Un trago rápido. Cura lo de un dedo.",
  },
  {
    id: "ron-medellin",
    name: "Ron Medellín",
    heal: 0.5,
    price: 2_000,
    description: "Endulza el golpe. Media mano de vida.",
  },
  {
    id: "aguardiente-antioqueno",
    name: "Aguardiente Antioqueño",
    heal: 1,
    price: 8_000,
    description: "Pega fuerte. Recupera 1 HP.",
  },
  {
    id: "whisky-buchanans",
    name: "Whisky Buchanan's",
    heal: 5,
    price: 40_000,
    description: "Media dosis de lujo. Medio corazón.",
  },
  {
    id: "smirnoff-tamarindo",
    name: "Smirnoff de tamarindo",
    heal: 10,
    price: 150_000,
    description: "La más cara. Cura un corazón completo.",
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
  return price.toLocaleString("en-US");
}

export function formatPotionHeal(heal: number): string {
  if (heal === 10) return "10 HP (1 corazón)";
  return `${heal} HP`;
}
