/** Anvil purchase price (enchanting consumes books, not cash). */

import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";

export const ANVIL_PRICE = 25_000;

export type EnchantKind = "luck" | "lure";
export type EnchantLevel = 0 | 1 | 2 | 3;

export function formatAnvilPrice(price: number): string {
  return formatCopCurrency(price);
}

export function enchantLevelLabel(level: EnchantLevel): string {
  if (level <= 0) return "ninguno";
  return "I".repeat(level);
}
