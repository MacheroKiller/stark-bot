import { describe, expect, test } from "bun:test";
import {
  LUXURIES,
  canBuyLuxury,
  formatLuxuryPrice,
  getLuxuriesByCategory,
  getLuxuryByCategoryIndex,
  getLuxuryCategories,
  luxurySellPrice,
  ownsLuxury,
  protectedLuxuryValue,
  type Luxury,
} from "./luxuries.catalog";

const FIXTURE: readonly Luxury[] = [
  {
    id: "r1",
    name: "R1",
    category: "moto",
    price: 1_000,
    description: "Una sola.",
  },
  {
    id: "ninja",
    name: "Ninja",
    category: "moto",
    price: 800,
    description: "Otra moto.",
  },
  {
    id: "yate",
    name: "Yate",
    category: "barco",
    price: 5_000,
    description: "Otra clase.",
  },
];

describe("luxuries catalog", () => {
  test("el catálogo trae 50 motos con nombre y precio", () => {
    expect(LUXURIES).toHaveLength(50);
    expect(getLuxuryCategories()).toEqual([
      "deportiva",
      "hyper",
      "naked",
      "adventure",
      "enduro",
      "turismo",
      "cruiser",
      "retro",
    ]);
    expect(new Set(LUXURIES.map((item) => item.id)).size).toBe(50);
    expect(
      LUXURIES.every(
        (item) => item.name && item.price > 0 && !item.description,
      ),
    ).toBe(true);
    expect(getLuxuryByCategoryIndex("deportiva", 1)?.name).toBe(
      "Ducati Panigale V4 R",
    );
    expect(getLuxuryByCategoryIndex("enduro", 5)?.price).toBe(700_000);
    expect(getLuxuryByCategoryIndex("hyper", 5)?.name).toBe("MTT 420-RR");
    expect(getLuxuryByCategoryIndex("hyper", 5)?.price).toBe(20_000_000);
  });

  test("agrupa por categoría y el índice es 1-based", () => {
    expect(getLuxuryCategories(FIXTURE)).toEqual(["moto", "barco"]);
    expect(
      getLuxuriesByCategory("moto", FIXTURE).map((item) => item.id),
    ).toEqual(["r1", "ninja"]);
    expect(getLuxuryByCategoryIndex("moto", 1, FIXTURE)?.id).toBe("r1");
    expect(getLuxuryByCategoryIndex("moto", 2, FIXTURE)?.id).toBe("ninja");
    expect(getLuxuryByCategoryIndex("Moto", 0, FIXTURE)).toBeUndefined();
    expect(getLuxuryByCategoryIndex("moto", 3, FIXTURE)).toBeUndefined();
  });

  test("vender devuelve el 90%", () => {
    expect(luxurySellPrice(1_000)).toBe(900);
    expect(luxurySellPrice(999)).toBe(899);
    expect(luxurySellPrice(1)).toBe(0);
    expect(formatLuxuryPrice(1_000)).toBe("$ 1.000");
  });

  test("no se recompra el mismo id y sí otro de la misma categoría", () => {
    const owned = ["r1"];
    expect(ownsLuxury(owned, "r1")).toBe(true);
    expect(canBuyLuxury(owned, "r1")).toBe(false);
    expect(canBuyLuxury(owned, "ninja")).toBe(true);
    expect(protectedLuxuryValue(owned, FIXTURE)).toBe(1_000);
  });
});
