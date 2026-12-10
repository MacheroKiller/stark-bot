import { describe, expect, test } from "bun:test";
import type { Card } from "./cards";
import { handValue, isNaturalBlackjack } from "./cards";
import {
  blackjackCredit,
  dealerShouldHit,
  resolveBlackjackOutcome,
} from "./blackjack.payouts";

function card(rank: Card["rank"], suit: Card["suit"] = "spades"): Card {
  return { rank, suit };
}

describe("handValue", () => {
  test("el as vale 11 o 1", () => {
    expect(handValue([card("A"), card("9")])).toBe(20);
    expect(handValue([card("A"), card("9"), card("5")])).toBe(15);
    expect(handValue([card("A"), card("A"), card("9")])).toBe(21);
  });

  test("las figuras valen 10", () => {
    expect(handValue([card("K"), card("Q")])).toBe(20);
  });
});

describe("isNaturalBlackjack", () => {
  test("21 con dos cartas es blackjack natural", () => {
    expect(isNaturalBlackjack([card("A"), card("K")])).toBe(true);
  });

  test("21 con más de dos cartas no es natural", () => {
    expect(isNaturalBlackjack([card("7"), card("7"), card("7")])).toBe(false);
  });
});

describe("dealerShouldHit", () => {
  test("pide con 16 o menos y se planta en 17", () => {
    expect(dealerShouldHit([card("10"), card("6")])).toBe(true);
    expect(dealerShouldHit([card("10"), card("7")])).toBe(false);
    expect(dealerShouldHit([card("A"), card("6")])).toBe(false);
  });
});

describe("resolveBlackjackOutcome", () => {
  test("blackjack natural gana contra 20", () => {
    expect(
      resolveBlackjackOutcome([card("A"), card("K")], [card("10"), card("Q")]),
    ).toBe("blackjack");
  });

  test("blackjack contra blackjack es empate", () => {
    expect(
      resolveBlackjackOutcome(
        [card("A"), card("K")],
        [card("A", "hearts"), card("Q")],
      ),
    ).toBe("push");
  });

  test("la mesa con blackjack gana contra 20", () => {
    expect(
      resolveBlackjackOutcome(
        [card("10"), card("Q")],
        [card("A"), card("J")],
      ),
    ).toBe("lose");
  });

  test("gana con más puntos y empata con iguales", () => {
    expect(
      resolveBlackjackOutcome([card("10"), card("9")], [card("10"), card("8")]),
    ).toBe("win");
    expect(
      resolveBlackjackOutcome([card("10"), card("8")], [card("9"), card("9")]),
    ).toBe("push");
  });

  test("pasarse de 21 pierde aunque la mesa también se pase", () => {
    expect(
      resolveBlackjackOutcome(
        [card("10"), card("9"), card("5")],
        [card("10"), card("8"), card("6")],
      ),
    ).toBe("lose");
  });

  test("si la mesa se pasa, el jugador que no se pasó gana", () => {
    expect(
      resolveBlackjackOutcome(
        [card("10"), card("8")],
        [card("10"), card("6"), card("K")],
      ),
    ).toBe("win");
  });
});

describe("blackjackCredit", () => {
  test("3:2 redondea hacia abajo", () => {
    expect(blackjackCredit(10, "blackjack")).toBe(25);
    expect(blackjackCredit(5, "blackjack")).toBe(12);
  });

  test("victoria 1:1, empate y derrota", () => {
    expect(blackjackCredit(10, "win")).toBe(20);
    expect(blackjackCredit(10, "push")).toBe(10);
    expect(blackjackCredit(10, "lose")).toBe(0);
  });
});
