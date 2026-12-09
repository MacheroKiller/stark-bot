import { describe, expect, test } from "bun:test";
import {
  COINFLIP_COOLDOWN_MS,
  CoinflipCooldown,
} from "./coinflip.cooldown";

describe("CoinflipCooldown", () => {
  test("allows first flip immediately", () => {
    const cd = new CoinflipCooldown();
    expect(cd.remainingMs("g", "u", 1_000)).toBe(0);
    expect(cd.tryAcquire("g", "u", 1_000)).toBe(true);
  });

  test("blocks until 15s elapse", () => {
    const cd = new CoinflipCooldown();
    expect(cd.tryAcquire("g", "u", 1_000)).toBe(true);
    expect(cd.tryAcquire("g", "u", 1_000 + COINFLIP_COOLDOWN_MS - 1)).toBe(
      false,
    );
    expect(cd.remainingMs("g", "u", 1_000 + 5_000)).toBe(
      COINFLIP_COOLDOWN_MS - 5_000,
    );
    expect(cd.tryAcquire("g", "u", 1_000 + COINFLIP_COOLDOWN_MS)).toBe(true);
  });

  test("tracks players independently per group", () => {
    const cd = new CoinflipCooldown();
    expect(cd.tryAcquire("g1", "u1", 1_000)).toBe(true);
    expect(cd.tryAcquire("g1", "u2", 1_000)).toBe(true);
    expect(cd.tryAcquire("g2", "u1", 1_000)).toBe(true);
    expect(cd.tryAcquire("g1", "u1", 1_001)).toBe(false);
  });

  test("release clears a player's cooldown", () => {
    const cd = new CoinflipCooldown();
    expect(cd.tryAcquire("g", "u", 1_000)).toBe(true);
    cd.release("g", "u");
    expect(cd.remainingMs("g", "u", 1_001)).toBe(0);
    expect(cd.tryAcquire("g", "u", 1_001)).toBe(true);
  });
});
