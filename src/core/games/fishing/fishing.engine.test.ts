import { describe, expect, test } from "bun:test";
import { getLootById } from "./loot.catalog";
import { FISHING_RODS, getRodById } from "./rods.catalog";
import {
  categoryWeights,
  lootWeights,
  megalodonChance,
  missChance,
  rollFishingCatch,
  type RodEnchantments,
} from "./fishing.engine";

const none: RodEnchantments = { luckOfTheSea: 0, lure: 0 };
const maxLure: RodEnchantments = { luckOfTheSea: 0, lure: 3 };

const wood = FISHING_RODS[0]!;
const netherite = FISHING_RODS[FISHING_RODS.length - 1]!;

describe("missChance", () => {
  test("better rod misses less than wood", () => {
    expect(missChance(netherite, none)).toBeLessThan(missChance(wood, none));
  });

  test("Lure reduces miss chance", () => {
    expect(missChance(wood, maxLure)).toBeLessThan(missChance(wood, none));
  });

  test("stays within 0–1", () => {
    expect(missChance(wood, none)).toBeGreaterThan(0);
    expect(missChance(netherite, maxLure)).toBeLessThan(1);
  });
});

describe("categoryWeights", () => {
  test("Luck of the Sea raises treasure vs unenchanted", () => {
    const base = categoryWeights(wood, 0);
    const lucky = categoryWeights(wood, 3);
    expect(lucky.treasure).toBeGreaterThan(base.treasure);
    expect(lucky.junk).toBeLessThan(base.junk);
  });

  test("netherite multiplies treasure above wood at same luck", () => {
    expect(categoryWeights(netherite, 0).treasure).toBeGreaterThan(
      categoryWeights(wood, 0).treasure,
    );
  });
});

describe("rollFishingCatch", () => {
  test("miss when first random is below missChance", () => {
    const miss = missChance(wood, none);
    const result = rollFishingCatch(wood, none, () => miss * 0.5);
    expect(result.kind).toBe("miss");
  });

  test("returns a catch when random avoids miss", () => {
    // First call: miss check (0.99 > miss) → hit; then category/item picks
    let calls = 0;
    const random = () => {
      calls += 1;
      if (calls === 1) return 0.99;
      return 0.01;
    };
    const result = rollFishingCatch(wood, none, random);
    expect(result.kind).toBe("catch");
    if (result.kind === "catch") {
      expect(result.item.id).toBeTruthy();
      expect(["fish", "junk", "treasure"]).toContain(result.category);
    }
  });
});

describe("megalodón según la caña", () => {
  test("oro mantiene el 0,5 % y las mejores cañas lo hacen más probable", () => {
    const chance = (id: string) => megalodonChance(getRodById(id)!);
    expect(chance("rod-gold")).toBeCloseTo(0.005, 5);
    expect(chance("rod-wood")).toBeLessThan(chance("rod-gold"));
    expect(chance("rod-netherite")).toBeGreaterThan(chance("rod-gold"));
    expect(chance("rod-netherite")).toBeCloseTo(0.0072, 4);
  });

  test("solo cambia el peso del megalodón", () => {
    const wood = lootWeights("fish", getRodById("rod-wood")!);
    expect(wood.find((item) => item.id === "raw-cod")?.weight).toBe(59);
    expect(wood.find((item) => item.id === "megalodon")?.weight).toBeCloseTo(
      getLootById("megalodon")!.weight * 0.55,
    );
  });
});
