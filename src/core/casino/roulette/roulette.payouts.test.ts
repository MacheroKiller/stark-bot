import { describe, expect, test } from "bun:test";
import type { RouletteBet } from "./roulette.bets";
import {
  getRouletteOdds,
  payoutAmount,
  profitAmount,
} from "./roulette.payouts";

function bet(
  partial: Omit<RouletteBet, "userJid" | "amount"> & {
    userJid?: string;
    amount?: number;
  },
): RouletteBet {
  return {
    userJid: partial.userJid ?? "user@lid",
    amount: partial.amount ?? 10,
    type: partial.type,
    values: partial.values,
  };
}

describe("getRouletteOdds", () => {
  test("straight wins at 35:1 when result is listed", () => {
    expect(
      getRouletteOdds(bet({ type: "straight", values: [34, 31, 20, 22] }), 31),
    ).toBe(35);
  });

  test("straight loses when result is not listed", () => {
    expect(
      getRouletteOdds(bet({ type: "straight", values: [34, 31, 20, 22] }), 7),
    ).toBeNull();
    expect(
      getRouletteOdds(bet({ type: "straight", values: [34, 31, 20, 22] }), 0),
    ).toBeNull();
  });

  test("red / black pay 1:1 and lose on 0", () => {
    expect(getRouletteOdds(bet({ type: "red", values: [] }), 7)).toBe(1);
    expect(getRouletteOdds(bet({ type: "black", values: [] }), 2)).toBe(1);
    expect(getRouletteOdds(bet({ type: "red", values: [] }), 2)).toBeNull();
    expect(getRouletteOdds(bet({ type: "black", values: [] }), 7)).toBeNull();
    expect(getRouletteOdds(bet({ type: "red", values: [] }), 0)).toBeNull();
    expect(getRouletteOdds(bet({ type: "black", values: [] }), 0)).toBeNull();
  });

  test("even / odd pay 1:1 and lose on 0", () => {
    expect(getRouletteOdds(bet({ type: "even", values: [] }), 2)).toBe(1);
    expect(getRouletteOdds(bet({ type: "odd", values: [] }), 7)).toBe(1);
    expect(getRouletteOdds(bet({ type: "even", values: [] }), 7)).toBeNull();
    expect(getRouletteOdds(bet({ type: "odd", values: [] }), 2)).toBeNull();
    expect(getRouletteOdds(bet({ type: "even", values: [] }), 0)).toBeNull();
    expect(getRouletteOdds(bet({ type: "odd", values: [] }), 0)).toBeNull();
  });
});

describe("payoutAmount / profitAmount", () => {
  test("straight stake 10 → profit 350 · payout 360", () => {
    expect(profitAmount(10, 35)).toBe(350);
    expect(payoutAmount(10, 35)).toBe(360);
  });
});
