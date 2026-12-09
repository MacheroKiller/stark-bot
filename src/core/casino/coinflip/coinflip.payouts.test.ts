import { describe, expect, test } from "bun:test";
import {
  COINFLIP_ODDS,
  getCoinflipOdds,
  payoutAmount,
  profitAmount,
} from "./coinflip.payouts";

describe("getCoinflipOdds", () => {
  test("pays 1:1 on a matching call", () => {
    expect(getCoinflipOdds("head", "head")).toBe(COINFLIP_ODDS);
    expect(getCoinflipOdds("tail", "tail")).toBe(1);
  });

  test("returns null on a miss", () => {
    expect(getCoinflipOdds("head", "tail")).toBeNull();
    expect(getCoinflipOdds("tail", "head")).toBeNull();
  });
});

describe("payoutAmount / profitAmount", () => {
  test("win credits stake + profit", () => {
    expect(payoutAmount(10, 1)).toBe(20);
    expect(profitAmount(10, 1)).toBe(10);
  });

  test("rejects invalid inputs", () => {
    expect(() => payoutAmount(-1, 1)).toThrow();
    expect(() => profitAmount(10, -1)).toThrow();
  });
});
