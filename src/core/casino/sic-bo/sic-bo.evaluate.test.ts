import { describe, expect, test } from "bun:test";
import type { DieValue } from "./dice";
import {
  countFace,
  didBetWin,
  isTriple,
  type SicBoDice,
} from "./sic-bo.evaluate";
import type { SicBoBet } from "./sic-bo.bets";

const dice = (a: DieValue, b: DieValue, c: DieValue): SicBoDice => [a, b, c];

function bet(
  partial: Omit<SicBoBet, "userJid" | "amount"> & {
    userJid?: string;
    amount?: number;
  },
): SicBoBet {
  return {
    userJid: partial.userJid ?? "u@lid",
    amount: partial.amount ?? 0,
    type: partial.type,
    value: partial.value,
  };
}

describe("isTriple / countFace", () => {
  test("detects triples", () => {
    expect(isTriple(dice(3, 3, 3))).toBe(true);
    expect(isTriple(dice(3, 3, 2))).toBe(false);
  });

  test("counts faces", () => {
    expect(countFace(dice(1, 2, 1), 1)).toBe(2);
    expect(countFace(dice(6, 6, 6), 6)).toBe(3);
  });
});

describe("didBetWin", () => {
  test("total matches exact sum", () => {
    expect(didBetWin(bet({ type: "total", value: 12 }), dice(4, 4, 4))).toBe(
      true,
    );
    expect(didBetWin(bet({ type: "total", value: 11 }), dice(4, 4, 4))).toBe(
      false,
    );
  });

  test("small wins on 4-10 unless triple", () => {
    expect(didBetWin(bet({ type: "small" }), dice(1, 2, 3))).toBe(true); // 6
    expect(didBetWin(bet({ type: "small" }), dice(5, 5, 5))).toBe(false); // triple 15
    expect(didBetWin(bet({ type: "small" }), dice(6, 6, 5))).toBe(false); // 17
  });

  test("big wins on 11-17 unless triple", () => {
    expect(didBetWin(bet({ type: "big" }), dice(6, 5, 4))).toBe(true); // 15
    expect(didBetWin(bet({ type: "big" }), dice(6, 6, 6))).toBe(false); // triple
    expect(didBetWin(bet({ type: "big" }), dice(1, 2, 3))).toBe(false); // 6
  });

  test("odd/even lose on any triple", () => {
    expect(didBetWin(bet({ type: "odd" }), dice(1, 2, 4))).toBe(true); // 7
    expect(didBetWin(bet({ type: "even" }), dice(1, 2, 3))).toBe(true); // 6
    expect(didBetWin(bet({ type: "odd" }), dice(1, 1, 1))).toBe(false);
    expect(didBetWin(bet({ type: "even" }), dice(2, 2, 2))).toBe(false);
  });

  test("single / double / triple by face count", () => {
    expect(didBetWin(bet({ type: "single", value: 4 }), dice(4, 1, 2))).toBe(
      true,
    );
    expect(didBetWin(bet({ type: "single", value: 4 }), dice(1, 2, 3))).toBe(
      false,
    );
    expect(didBetWin(bet({ type: "double", value: 4 }), dice(4, 4, 1))).toBe(
      true,
    );
    expect(didBetWin(bet({ type: "double", value: 4 }), dice(4, 1, 2))).toBe(
      false,
    );
    expect(didBetWin(bet({ type: "triple", value: 4 }), dice(4, 4, 4))).toBe(
      true,
    );
    expect(didBetWin(bet({ type: "triple", value: 4 }), dice(4, 4, 1))).toBe(
      false,
    );
    expect(didBetWin(bet({ type: "triple", value: 5 }), dice(4, 4, 4))).toBe(
      false,
    );
  });
});
