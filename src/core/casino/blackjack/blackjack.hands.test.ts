import { describe, expect, test } from "bun:test";
import { BlackjackHandBook } from "./blackjack.hands";

describe("BlackjackHandBook", () => {
  test("una mano por jugador y ronda", () => {
    const book = new BlackjackHandBook();
    const hand = {
      userJid: "u1",
      amount: 10,
      cards: [],
      stood: false,
      busted: false,
      settled: false,
    };

    expect(book.placeHand("g", hand).ok).toBe(true);
    expect(book.placeHand("g", hand)).toEqual({
      ok: false,
      reason: "already_bet",
    });
    expect(book.getHands("g")).toHaveLength(1);
  });
});
