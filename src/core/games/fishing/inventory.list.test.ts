import { describe, expect, test } from "bun:test";
import { ENCHANT_BOOKS } from "./enchant-books.catalog";
import {
  FISHING_LOOT,
  fishingInventorySellValue,
  formatFishingInventory,
  formatLootSellPrice,
  getLootByIndex,
  lootInCategory,
  ownedFishingStacks,
} from "./loot.catalog";

describe("owned fishing stacks", () => {
  test("usa el índice del catálogo y omite lo que no tenés", () => {
    const salmon = FISHING_LOOT.findIndex((item) => item.id === "raw-salmon") + 1;
    const book = FISHING_LOOT.findIndex((item) => item.id === "book-luck-1") + 1;

    const stacks = ownedFishingStacks(
      [{ id: "raw-salmon", qty: 2 }],
      [{ id: "book-luck-1", qty: 1 }],
    );

    expect(stacks).toEqual([
      { index: salmon, id: "raw-salmon", name: "Salmón crudo", qty: 2 },
      { index: book, id: "book-luck-1", name: "Libro · Luck of the Sea I", qty: 1 },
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
    expect(fishingInventorySellValue(stacks)).toBe(120);
    const text = formatFishingInventory(stacks);
    expect(text).toContain(`Salmón crudo · x2 · ${formatLootSellPrice(60)}`);
    expect(text).not.toContain(formatLootSellPrice(1_200));
    expect(text).toContain("Valor:");
  });
});

describe("loot catalog", () => {
  test("los números que ya usan los jugadores no cambian", () => {
    expect(getLootByIndex(1)?.id).toBe("raw-cod");
    expect(getLootByIndex(4)?.id).toBe("tropical-fish");
    expect(getLootByIndex(5)?.id).toBe("lily-pad");
    expect(getLootByIndex(25)?.id).toBe("saddle");
    expect(getLootByIndex(26)?.id).toBe("sardine");
  });

  test("ids y nombres únicos", () => {
    expect(new Set(FISHING_LOOT.map((i) => i.id)).size).toBe(FISHING_LOOT.length);
    expect(new Set(FISHING_LOOT.map((i) => i.name)).size).toBe(FISHING_LOOT.length);
  });

  test("todos los libros se ven en el inventario; los III no se pescan", () => {
    const stacks = ownedFishingStacks(
      [],
      ENCHANT_BOOKS.map((book) => ({ id: book.id, qty: 1 })),
    );
    expect(stacks).toHaveLength(ENCHANT_BOOKS.length);

    const treasure = lootInCategory("treasure").map((i) => i.id);
    expect(treasure).toContain("book-lure-2");
    expect(treasure).not.toContain("book-lure-3");
    expect(treasure).not.toContain("book-luck-3");
  });
});
