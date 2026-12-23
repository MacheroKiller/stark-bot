import { describe, expect, test } from "bun:test";
import { ANVIL_PRICE, enchantLevelLabel } from "./anvil.pricing";
import {
  bookCombination,
  getEnchantBook,
  pickBookToApply,
} from "./enchant-books.catalog";

describe("anvil + books", () => {
  test("anvil has a shop price", () => {
    expect(ANVIL_PRICE).toBeGreaterThan(0);
  });

  test("enchantLevelLabel", () => {
    expect(enchantLevelLabel(0)).toBe("ninguno");
    expect(enchantLevelLabel(3)).toBe("III");
  });

  test("two equal books make the next level, up to III", () => {
    expect(bookCombination("lure", 1)?.to.id).toBe("book-lure-2");
    expect(bookCombination("lure", 2)?.to.id).toBe("book-lure-3");
    expect(bookCombination("lure", 3)).toBeNull();
    expect(bookCombination("luck", 1)!.xpCost).toBeGreaterThan(0);
  });

  test("pickBookToApply takes the best affordable book above the rod level", () => {
    const owned = [
      { id: "book-lure-3", qty: 1 },
      { id: "book-lure-1", qty: 1 },
    ];
    expect(pickBookToApply("lure", 0, owned, 500)?.id).toBe("book-lure-3");
    expect(pickBookToApply("lure", 0, owned, 30)?.id).toBe("book-lure-1");
    expect(pickBookToApply("lure", 0, owned, 0)?.id).toBe("book-lure-1");
    expect(pickBookToApply("lure", 3, owned, 500)).toBeNull();
    expect(pickBookToApply("luck", 0, owned, 500)).toBeNull();
  });

  test("better books cost more XP", () => {
    const i = getEnchantBook("luck", 1)!;
    const ii = getEnchantBook("luck", 2)!;
    const iii = getEnchantBook("luck", 3)!;
    expect(ii.xpCost).toBeGreaterThan(i.xpCost);
    expect(iii.xpCost).toBeGreaterThan(ii.xpCost);
  });
});
