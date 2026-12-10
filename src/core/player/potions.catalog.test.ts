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

  test("la más fuerte cura la vida completa", () => {
    expect(Math.max(...POTIONS.map((p) => p.heal))).toBe(100);
    expect(getPotionById("smirnoff-tamarindo")?.heal).toBe(100);
    expect(getPotionById("jugo-hit")?.heal).toBe(5);
  });

  test("la más cara cuesta 7000", () => {
    expect(Math.max(...POTIONS.map((p) => p.price))).toBe(7_000);
    expect(getPotionById("jugo-hit")?.price).toBe(150);
  });

  test("getPotionByIndex es 1-based", () => {
    expect(getPotionByIndex(1)?.id).toBe("jugo-hit");
    expect(getPotionByIndex(0)).toBeUndefined();
    expect(getPotionByIndex(6)).toBeUndefined();
  });
});
