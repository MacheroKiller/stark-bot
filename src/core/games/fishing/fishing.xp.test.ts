import { describe, expect, test } from "bun:test";
import { FISHING_XP_MAX, FISHING_XP_MIN, rollFishingXp } from "./fishing.xp";

describe("rollFishingXp", () => {
  test("miss stays in 1–3", () => {
    for (let i = 0; i < 20; i++) {
      const xp = rollFishingXp("miss", () => i / 20);
      expect(xp).toBeGreaterThanOrEqual(FISHING_XP_MIN);
      expect(xp).toBeLessThanOrEqual(3);
    }
  });

  test("catch stays in 2–6", () => {
    for (let i = 0; i < 20; i++) {
      const xp = rollFishingXp("catch", () => i / 20);
      expect(xp).toBeGreaterThanOrEqual(2);
      expect(xp).toBeLessThanOrEqual(FISHING_XP_MAX);
    }
  });
});
