import { describe, expect, test } from "bun:test";
import {
  EUROPEAN_ORDER,
  POCKET_COUNT,
  SECTOR_DEGREES,
  landingRotationDegrees,
  pocketColor,
  pocketIndex,
  spinEuropean,
} from "./wheel";
import { spinFrameRotation } from "./roulette.gif";

describe("European wheel", () => {
  test("has 37 unique pockets 0–36", () => {
    expect(EUROPEAN_ORDER).toHaveLength(37);
    expect(new Set(EUROPEAN_ORDER).size).toBe(37);
    const order = EUROPEAN_ORDER as readonly number[];
    for (let n = 0; n <= 36; n++) {
      expect(order).toContain(n);
    }
  });

  test("pocketColor", () => {
    expect(pocketColor(0)).toBe("green");
    expect(pocketColor(7)).toBe("red");
    expect(pocketColor(2)).toBe("black");
  });

  test("spinEuropean returns a valid pocket", () => {
    const order = EUROPEAN_ORDER as readonly number[];
    for (let i = 0; i < 20; i++) {
      const n = spinEuropean();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(36);
      expect(order).toContain(n);
    }
  });
});

describe("landingRotationDegrees", () => {
  function pocketCenterAngleFromTop(rotation: number, pocket: number): number {
    const i = pocketIndex(pocket);
    const unrotatedCenter = (i + 0.5) * SECTOR_DEGREES;
    return (unrotatedCenter + rotation) % 360;
  }

  test.each([0, 7, 15, 32, 36])(
    "pocket %i center lands under the top pointer",
    (n) => {
      const rotation = landingRotationDegrees(n);
      const angle = pocketCenterAngleFromTop(rotation, n);
      // Under the pointer ≈ 0° (or 360°) from top, clockwise along the wheel.
      const dist = Math.min(angle, 360 - angle);
      expect(dist).toBeLessThan(1e-9);
    },
  );

  test("final spin frame matches landing angle (mod 360)", () => {
    for (const n of [0, 7, 26] as const) {
      const landing = landingRotationDegrees(n);
      const last = spinFrameRotation(n, 27, 28, 5);
      expect(((last % 360) + 360) % 360).toBeCloseTo(landing, 10);
    }
  });

  test("POCKET_COUNT matches order length", () => {
    expect(POCKET_COUNT).toBe(EUROPEAN_ORDER.length);
  });
});
