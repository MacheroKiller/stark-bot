import { beforeEach, describe, expect, test } from "bun:test";
import {
  DrugBuffTracker,
  applyAttackHitMultiplier,
  applyGainMultiplier,
  drugBuffs,
  lostStakeSaved,
} from "./drug-buffs";

describe("DrugBuffTracker", () => {
  let tracker: DrugBuffTracker;

  beforeEach(() => {
    tracker = new DrugBuffTracker();
  });

  test("activa y expira", () => {
    const now = 1_000_000;
    tracker.activate("g", "u", "gain_x2", 120_000, now);
    expect(tracker.has("g", "u", "gain_x2", now + 60_000)).toBe(true);
    expect(tracker.has("g", "u", "gain_x2", now + 120_000)).toBe(false);
  });

  test("efectos distintos no se pisan", () => {
    tracker.activate("g", "u", "gain_x2", 120_000, 0);
    tracker.activate("g", "u", "untouchable", 120_000, 0);
    expect(tracker.has("g", "u", "gain_x2", 1)).toBe(true);
    expect(tracker.has("g", "u", "untouchable", 1)).toBe(true);
  });
});

describe("drug effect helpers", () => {
  test("perico duplica ganancias", () => {
    expect(applyGainMultiplier(100, true)).toBe(200);
    expect(applyGainMultiplier(100, false)).toBe(100);
  });

  test("popper multiplica acierto y capea a 1", () => {
    expect(applyAttackHitMultiplier(0.08, true)).toBeCloseTo(0.4);
    expect(applyAttackHitMultiplier(0.3, true)).toBe(1);
    expect(applyAttackHitMultiplier(0.3, false)).toBe(0.3);
  });

  test("happy brownies solo devuelve la apuesta si el buff está y el roll acierta", () => {
    drugBuffs.clear();
    expect(lostStakeSaved("g", "u", () => 0)).toBe(false);

    drugBuffs.activate("g", "u", "keep_stake", 60_000);
    expect(lostStakeSaved("g", "u", () => 0.04)).toBe(true);
    expect(lostStakeSaved("g", "u", () => 0.05)).toBe(false);
    expect(lostStakeSaved("g", "u", () => 0.99)).toBe(false);
    drugBuffs.clear();
  });
});
