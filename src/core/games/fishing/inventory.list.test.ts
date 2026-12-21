import { describe, expect, test } from "bun:test";
import {
  FISHING_LOOT,
  fishingInventorySellValue,
  formatFishingInventory,
  formatLootSellPrice,
  ownedFishingStacks,
} from "./loot.catalog";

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
    expect(fishingInventorySellValue(stacks)).toBe(120);
    const text = formatFishingInventory(stacks);
    expect(text).toContain(`Salmón crudo · x2 · ${formatLootSellPrice(60)}`);
    expect(text).not.toContain(formatLootSellPrice(1_200));
    expect(text).toContain("Valor:");
  });
});
