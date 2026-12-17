import { describe, expect, test } from "bun:test";
import { ANVIL_PRICE, enchantLevelLabel } from "./anvil.pricing";
import { bookForNextEnchant } from "./enchant-books.catalog";

describe("anvil + books", () => {
  test("anvil has a shop price", () => {
    expect(ANVIL_PRICE).toBeGreaterThan(0);
  });

  test("enchantLevelLabel", () => {
    expect(enchantLevelLabel(0)).toBe("ninguno");
    expect(enchantLevelLabel(3)).toBe("III");
  });

  test("bookForNextEnchant requires sequential books", () => {
    expect(bookForNextEnchant("luck", 0)?.id).toBe("book-luck-1");
    expect(bookForNextEnchant("luck", 1)?.id).toBe("book-luck-2");
    expect(bookForNextEnchant("luck", 3)).toBeNull();
  });

  test("better books cost more XP", () => {
    const i = bookForNextEnchant("luck", 0)!;
    const ii = bookForNextEnchant("luck", 1)!;
    const iii = bookForNextEnchant("luck", 2)!;
    expect(ii.xpCost).toBeGreaterThan(i.xpCost);
    expect(iii.xpCost).toBeGreaterThan(ii.xpCost);
  });
});
