/**
 * Enchanted books for fishing rods (applied on the anvil).
 * Obtained only by fishing treasure — not sold in the shop.
 */

import type { EnchantKind, EnchantLevel } from "./anvil.pricing";

export interface EnchantBook {
  id: string;
  name: string;
  kind: EnchantKind;
  /** Book level I–III (what it applies / upgrades the rod to). */
  level: 1 | 2 | 3;
  /** Fishing XP consumed when applying this book on the anvil. */
  xpCost: number;
}

/** Higher book levels cost more XP to apply. */
const XP_BY_LEVEL: Record<1 | 2 | 3, number> = {
  1: 20,
  2: 45,
  3: 90,
};

export const ENCHANT_BOOKS: readonly EnchantBook[] = [
  {
    id: "book-luck-1",
    name: "Libro · Luck of the Sea I",
    kind: "luck",
    level: 1,
    xpCost: XP_BY_LEVEL[1],
  },
  {
    id: "book-luck-2",
    name: "Libro · Luck of the Sea II",
    kind: "luck",
    level: 2,
    xpCost: XP_BY_LEVEL[2],
  },
  {
    id: "book-luck-3",
    name: "Libro · Luck of the Sea III",
    kind: "luck",
    level: 3,
    xpCost: XP_BY_LEVEL[3],
  },
  {
    id: "book-lure-1",
    name: "Libro · Lure I",
    kind: "lure",
    level: 1,
    xpCost: XP_BY_LEVEL[1],
  },
  {
    id: "book-lure-2",
    name: "Libro · Lure II",
    kind: "lure",
    level: 2,
    xpCost: XP_BY_LEVEL[2],
  },
  {
    id: "book-lure-3",
    name: "Libro · Lure III",
    kind: "lure",
    level: 3,
    xpCost: XP_BY_LEVEL[3],
  },
] as const;

export function getEnchantBookById(id: string): EnchantBook | undefined {
  return ENCHANT_BOOKS.find((book) => book.id === id);
}

export function getEnchantBook(
  kind: EnchantKind,
  level: 1 | 2 | 3,
): EnchantBook | undefined {
  return ENCHANT_BOOKS.find(
    (book) => book.kind === kind && book.level === level,
  );
}

/** Book needed to raise rod from `currentLevel` to the next. */
export function bookForNextEnchant(
  kind: EnchantKind,
  currentLevel: EnchantLevel,
): EnchantBook | null {
  if (currentLevel >= 3) return null;
  const next = (currentLevel + 1) as 1 | 2 | 3;
  return getEnchantBook(kind, next) ?? null;
}
