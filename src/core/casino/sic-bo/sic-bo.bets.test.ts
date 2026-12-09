import { beforeEach, describe, expect, test } from "bun:test";
import { SicBoBetBook } from "./sic-bo.bets";

const GROUP = "120363432697830377@g.us";
const USER_A = "111@lid";
const USER_B = "222@lid";

describe("SicBoBetBook", () => {
  let book: SicBoBetBook;

  beforeEach(() => {
    book = new SicBoBetBook();
  });

  test("places the first bet for a user", () => {
    const result = book.placeBet(GROUP, {
      userJid: USER_A,
      type: "total",
      value: 12,
      amount: 0,
      displayName: "Alice",
    });

    expect(result.ok).toBe(true);
    expect(book.hasBet(GROUP, USER_A)).toBe(true);
    expect(book.getBets(GROUP)).toHaveLength(1);
    expect(book.getBets(GROUP)[0]?.value).toBe(12);
    expect(book.getBets(GROUP)[0]?.displayName).toBe("Alice");
  });

  test("rejects a second bet from the same user in the same round", () => {
    book.placeBet(GROUP, {
      userJid: USER_A,
      type: "total",
      value: 12,
      amount: 0,
    });

    const second = book.placeBet(GROUP, {
      userJid: USER_A,
      type: "big",
      amount: 5,
    });

    expect(second).toEqual({ ok: false, reason: "already_bet" });
    expect(book.getBets(GROUP)).toHaveLength(1);
    expect(book.getBets(GROUP)[0]?.type).toBe("total");
  });

  test("allows different users to bet in the same round", () => {
    book.placeBet(GROUP, {
      userJid: USER_A,
      type: "small",
      amount: 0,
    });
    const other = book.placeBet(GROUP, {
      userJid: USER_B,
      type: "single",
      value: 4,
      amount: 1,
    });

    expect(other.ok).toBe(true);
    expect(book.getBets(GROUP)).toHaveLength(2);
  });

  test("clearBets resets the round so users can bet again", () => {
    book.placeBet(GROUP, {
      userJid: USER_A,
      type: "odd",
      amount: 0,
    });
    book.clearBets(GROUP);

    expect(book.hasBet(GROUP, USER_A)).toBe(false);
    expect(book.getBets(GROUP)).toEqual([]);

    const again = book.placeBet(GROUP, {
      userJid: USER_A,
      type: "even",
      amount: 0,
    });
    expect(again.ok).toBe(true);
  });
});
