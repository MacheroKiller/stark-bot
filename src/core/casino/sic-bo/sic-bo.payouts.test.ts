import { describe, expect, test } from "bun:test";
import type { DieValue } from "./dice";
import type { SicBoBet } from "./sic-bo.bets";
import type { SicBoDice } from "./sic-bo.evaluate";
import { getSicBoOdds, payoutAmount, profitAmount } from "./sic-bo.payouts";

const dice = (a: DieValue, b: DieValue, c: DieValue): SicBoDice => [a, b, c];

function bet(
  partial: Omit<SicBoBet, "userJid" | "amount"> & {
    userJid?: string;
    amount?: number;
  },
): SicBoBet {
  return {
    userJid: partial.userJid ?? "u@lid",
    amount: partial.amount ?? 10,
    type: partial.type,
    value: partial.value,
  };
}

describe("getSicBoOdds", () => {
  test("returns null when bet loses", () => {
    expect(getSicBoOdds(bet({ type: "small" }), dice(6, 6, 5))).toBeNull();
    expect(
      getSicBoOdds(bet({ type: "total", value: 4 }), dice(1, 2, 3)),
    ).toBeNull();
  });

  test("side bets pay 1:1", () => {
    expect(getSicBoOdds(bet({ type: "small" }), dice(1, 2, 3))).toBe(1);
    expect(getSicBoOdds(bet({ type: "big" }), dice(6, 5, 4))).toBe(1);
    expect(getSicBoOdds(bet({ type: "odd" }), dice(1, 2, 4))).toBe(1);
    expect(getSicBoOdds(bet({ type: "even" }), dice(1, 2, 3))).toBe(1);
  });

  test("double / triple odds", () => {
    expect(getSicBoOdds(bet({ type: "double", value: 4 }), dice(4, 4, 1))).toBe(
      11,
    );
    expect(getSicBoOdds(bet({ type: "triple", value: 4 }), dice(4, 4, 4))).toBe(
      180,
    );
  });

  test("totals pay more for rarer sums", () => {
    expect(getSicBoOdds(bet({ type: "total", value: 4 }), dice(1, 1, 2))).toBe(
      62,
    );
    expect(getSicBoOdds(bet({ type: "total", value: 12 }), dice(3, 4, 5))).toBe(
      7,
    );
    expect(getSicBoOdds(bet({ type: "total", value: 10 }), dice(1, 4, 5))).toBe(
      6,
    );
    expect(getSicBoOdds(bet({ type: "total", value: 17 }), dice(6, 6, 5))).toBe(
      62,
    );
  });

  test("single pays 1 / 2 / 12 by face count", () => {
    expect(getSicBoOdds(bet({ type: "single", value: 4 }), dice(4, 1, 2))).toBe(
      1,
    );
    expect(getSicBoOdds(bet({ type: "single", value: 4 }), dice(4, 4, 1))).toBe(
      2,
    );
    expect(getSicBoOdds(bet({ type: "single", value: 4 }), dice(4, 4, 4))).toBe(
      12,
    );
  });
});

describe("payoutAmount / profitAmount", () => {
  test("stake 0 yields 0", () => {
    expect(payoutAmount(0, 62)).toBe(0);
    expect(profitAmount(0, 62)).toBe(0);
  });

  test("credits stake plus profit", () => {
    expect(payoutAmount(10, 1)).toBe(20);
    expect(profitAmount(10, 1)).toBe(10);
    expect(payoutAmount(10, 62)).toBe(630);
    expect(profitAmount(10, 62)).toBe(620);
  });
});
