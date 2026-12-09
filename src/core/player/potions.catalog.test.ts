import { describe, expect, test } from "bun:test";
import {
  POTIONS,
  getPotionById,
  getPotionByIndex,
} from "./potions.catalog";

describe("potions catalog", () => {
  test("tiene exactamente 5 licores", () => {
    expect(POTIONS).toHaveLength(5);
  });

  test("la más fuerte cura un corazón (10 HP)", () => {
    expect(Math.max(...POTIONS.map((p) => p.heal))).toBe(10);
    expect(getPotionById("smirnoff-tamarindo")?.heal).toBe(10);
  });

  test("la más cara cuesta 150000", () => {
    expect(Math.max(...POTIONS.map((p) => p.price))).toBe(150_000);
  });

  test("getPotionByIndex es 1-based", () => {
    expect(getPotionByIndex(1)?.id).toBe("jugo-hit");
    expect(getPotionByIndex(0)).toBeUndefined();
    expect(getPotionByIndex(6)).toBeUndefined();
  });
});
