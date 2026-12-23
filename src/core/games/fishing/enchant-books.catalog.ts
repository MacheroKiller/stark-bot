/**
 * Enchanted books for fishing rods (applied on the anvil).
 * They come from fishing treasure or from combining two equal books.
 * Not sold in the shop.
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

/** Identical books consumed by one anvil combination. */
export const BOOKS_PER_COMBINE = 2;

export interface BookCombination {
  from: EnchantBook;
  to: EnchantBook;
  /** Fishing XP consumed: the same as applying one of the source books. */
  xpCost: number;
}

/** Two books of `level` make one of the next level; null for the top level. */
export function bookCombination(
  kind: EnchantKind,
  level: number,
): BookCombination | null {
  const from = ENCHANT_BOOKS.find((b) => b.kind === kind && b.level === level);
  const to = ENCHANT_BOOKS.find(
    (b) => b.kind === kind && b.level === level + 1,
  );
  return from && to ? { from, to, xpCost: from.xpCost } : null;
}

/**
 * Book used when the player names no level: the best one they own that
 * improves the rod and that their XP can pay (else the cheapest owned, so the
 * caller can say how much XP is missing).
 */
export function pickBookToApply(
  kind: EnchantKind,
  currentLevel: EnchantLevel,
  owned: readonly { id: string; qty: number }[],
  fishingXp: number,
): EnchantBook | null {
  const usable = ENCHANT_BOOKS.filter(
    (book) =>
      book.kind === kind &&
      book.level > currentLevel &&
      owned.some((stack) => stack.id === book.id && stack.qty > 0),
  );
  return (
    usable.filter((book) => book.xpCost <= fishingXp).at(-1) ??
    usable[0] ??
    null
  );
}
