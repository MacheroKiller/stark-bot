import { describe, expect, test } from "bun:test";
import { RouletteBetBook } from "./roulette.bets";

describe("RouletteBetBook", () => {
  test("one bet per user per round", () => {
    const book = new RouletteBetBook();
    const a = {
      userJid: "a@lid",
      type: "straight" as const,
      amount: 5,
      values: [7, 14],
    };
    expect(book.placeBet("g1", a).ok).toBe(true);
    expect(book.placeBet("g1", { ...a, amount: 9 }).ok).toBe(false);
    expect(book.getBets("g1")).toHaveLength(1);
    book.clearBets("g1");
    expect(book.getBets("g1")).toHaveLength(0);
  });
});
