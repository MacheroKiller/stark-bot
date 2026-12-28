import { describe, expect, test } from "bun:test";
import { POTIONS, getPotionById, getPotionByIndex } from "./potions.catalog";

describe("potions catalog", () => {
  test("tiene exactamente 5 licores", () => {
    expect(POTIONS).toHaveLength(5);
  });

  test("la más fuerte cura la vida completa", () => {
    expect(Math.max(...POTIONS.map((p) => p.heal))).toBe(100);
    expect(getPotionById("smirnoff-tamarindo")?.heal).toBe(100);
    expect(getPotionById("jugo-hit")?.heal).toBe(5);
  });

  test("la más cara cuesta 50000", () => {
    expect(Math.max(...POTIONS.map((p) => p.price))).toBe(50_000);
    expect(getPotionById("jugo-hit")?.price).toBe(3_500);
  });

  test("cada bebida más fuerte cuesta menos por HP", () => {
    for (let i = 1; i < POTIONS.length; i++) {
      const weaker = POTIONS[i - 1]!;
      const stronger = POTIONS[i]!;
      expect(stronger.heal).toBeGreaterThan(weaker.heal);
      expect(stronger.price / stronger.heal).toBeLessThan(
        weaker.price / weaker.heal,
      );
    }
  });

  test("getPotionByIndex es 1-based", () => {
    expect(getPotionByIndex(1)?.id).toBe("jugo-hit");
    expect(getPotionByIndex(0)).toBeUndefined();
    expect(getPotionByIndex(6)).toBeUndefined();
  });
});
