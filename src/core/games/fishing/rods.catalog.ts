/**
 * Tiered fishing rods (Minecraft-inspired materials; vanilla MC has one rod).
 */

import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";

export interface FishingRod {
  id: string;
  name: string;
  /** 1 = wood … 6 = netherite */
  tier: number;
  price: number;
  /**
   * Multiplier on treasure category weight (and inverse on miss).
   * Lower tiers catch fewer rares.
   */
  rarityMultiplier: number;
  description: string;
}

export const FISHING_RODS: readonly FishingRod[] = [
  {
    id: "rod-wood",
    name: "Caña de madera",
    tier: 1,
    price: 1_500,
    rarityMultiplier: 0.55,
    description: "Básica. Poco botín raro.",
  },
  {
    id: "rod-copper",
    name: "Caña de cobre",
    tier: 2,
    price: 4_500,
    rarityMultiplier: 0.7,
    description: "Un poco más fiable.",
  },
  {
    id: "rod-iron",
    name: "Caña de hierro",
    tier: 3,
    price: 12_000,
    rarityMultiplier: 0.85,
    description: "Estándar sólido.",
  },
  {
    id: "rod-gold",
    name: "Caña de oro",
    tier: 4,
    price: 35_000,
    rarityMultiplier: 1.0,
    description: "Buena suerte al pescar.",
  },
  {
    id: "rod-emerald",
    name: "Caña de esmeralda",
    tier: 5,
    price: 120_000,
    rarityMultiplier: 1.2,
    description: "Alta rareza.",
  },
  {
    id: "rod-netherite",
    name: "Caña de netherite",
    tier: 6,
    price: 450_000,
    rarityMultiplier: 1.45,
    description: "La mejor caña.",
  },
] as const;

export function getRodById(id: string): FishingRod | undefined {
  return FISHING_RODS.find((rod) => rod.id === id);
}

/** 1-based shop index. */
export function getRodByIndex(index: number): FishingRod | undefined {
  if (!Number.isInteger(index) || index < 1) return undefined;
  return FISHING_RODS[index - 1];
}

export function formatRodPrice(price: number): string {
  return formatCopCurrency(price);
}
