import { describe, expect, test } from "bun:test";
import {
  FISHING_COOLDOWN_MS,
  FishingCooldown,
} from "./fishing.cooldown";

describe("FishingCooldown", () => {
  test("allows first cast then blocks until cooldown", () => {
    const cd = new FishingCooldown();
    const now = 1_000_000;
    expect(cd.tryAcquire("g", "u", now)).toBe(true);
    expect(cd.tryAcquire("g", "u", now + 1_000)).toBe(false);
    expect(cd.remainingMs("g", "u", now + 1_000)).toBe(
      FISHING_COOLDOWN_MS - 1_000,
    );
    expect(cd.tryAcquire("g", "u", now + FISHING_COOLDOWN_MS)).toBe(true);
  });

  test("isolates users and groups", () => {
    const cd = new FishingCooldown();
    const now = 5_000;
    expect(cd.tryAcquire("g1", "u1", now)).toBe(true);
    expect(cd.tryAcquire("g1", "u2", now)).toBe(true);
    expect(cd.tryAcquire("g2", "u1", now)).toBe(true);
  });
});
