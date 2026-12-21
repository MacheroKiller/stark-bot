import { describe, expect, test } from "bun:test";
import {
  FISHING_LOOT,
  fishingInventorySellValue,
  formatFishingInventory,
  formatLootSellPrice,
  getLootById,
  isEnchantBookLootId,
  lootInCategory,
  MEGALODON_ID,
  ownedFishingStacks,
} from "./loot.catalog";
import { getEnchantBookById } from "./enchant-books.catalog";

describe("owned fishing stacks", () => {
  test("usa el índice del catálogo y omite lo que no tenés", () => {
    const salmon =
      FISHING_LOOT.findIndex((item) => item.id === "raw-salmon") + 1;
    const book =
      FISHING_LOOT.findIndex((item) => item.id === "book-luck-1") + 1;

    const stacks = ownedFishingStacks(
      [{ id: "raw-salmon", qty: 2 }],
      [{ id: "book-luck-1", qty: 1 }],
    );

    expect(stacks).toEqual([
      { index: salmon, id: "raw-salmon", name: "Salmón crudo", qty: 2 },
      {
        index: book,
        id: "book-luck-1",
        name: "Libro · Luck of the Sea I",
        qty: 1,
      },
    ]);
    expect(stacks[0]!.index).toBeGreaterThan(1);
  });

  test("inventario vacío", () => {
    expect(formatFishingInventory([])).toContain("No tenés botín");
  });

  test("el valor suma la venta y deja afuera los libros", () => {
    const stacks = ownedFishingStacks(
      [{ id: "raw-salmon", qty: 2 }],
      [{ id: "book-luck-1", qty: 1 }],
    );
    expect(fishingInventorySellValue(stacks)).toBe(360);
    const text = formatFishingInventory(stacks);
    expect(text).toContain(`Salmón crudo · x2 · ${formatLootSellPrice(180)}`);
    expect(text).not.toContain(formatLootSellPrice(1_200));
    expect(text).toContain("Valor:");
  });
});

describe("catálogo de pesca", () => {
  test("el megalodón es el 1 % de los peces y vale 10.000", () => {
    const fish = lootInCategory("fish");
    const total = fish.reduce((sum, item) => sum + item.weight, 0);
    const megalodon = getLootById(MEGALODON_ID)!;
    expect(megalodon.category).toBe("fish");
    expect(megalodon.sellPrice).toBe(10_000);
    expect(megalodon.weight / total).toBeCloseTo(0.01);
  });

  test("los libros III salen como tesoro y se guardan como libros", () => {
    for (const id of ["book-luck-3", "book-lure-3"]) {
      expect(getLootById(id)?.category).toBe("treasure");
      expect(isEnchantBookLootId(id)).toBe(true);
      expect(getEnchantBookById(id)?.level).toBe(3);
    }
  });
});
