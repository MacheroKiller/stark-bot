import { describe, expect, test } from "bun:test";
import { parseGiveCommand } from "./give.parse";

describe("parseGiveCommand", () => {
  test("lee XP, pez, libro, caña y yunque", () => {
    expect(parseGiveCommand("/give @user xp 100")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "xp", amount: 100 },
    });
    expect(parseGiveCommand("/give me fish 3 5")).toEqual({
      ok: true,
      target: "me",
      action: { kind: "fish", index: 3, qty: 5 },
    });
    expect(parseGiveCommand("/give @user fish 3")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "fish", index: 3, qty: 1 },
    });
    expect(parseGiveCommand("/give @user book luck 2 1")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "book", enchant: "luck", level: 2, qty: 1 },
    });
    expect(parseGiveCommand("/give @user book lure 3")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "book", enchant: "lure", level: 3, qty: 1 },
    });
    expect(parseGiveCommand("/give @user rod 6")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "rod", tier: 6, luck: 0, lure: 0 },
    });
    expect(parseGiveCommand("/give @user rod 4 luck 2 lure 1")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "rod", tier: 4, luck: 2, lure: 1 },
    });
    expect(parseGiveCommand("/give @user rod 4 lure 1 luck 2")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "rod", tier: 4, luck: 2, lure: 1 },
    });
    expect(parseGiveCommand("/give @user anvil")).toEqual({
      ok: true,
      target: "mention",
      action: { kind: "anvil" },
    });
  });

  test.each([
    "/give",
    "/give @user",
    "/give user xp 10",
    "/give @user xp 0",
    "/give @user xp",
    "/give @user fish",
    "/give @user fish 3 0",
    "/give @user book luck 0",
    "/give @user book luck 4",
    "/give @user rod 7",
    "/give @user rod 1 luck 4",
    "/give @user rod 1 luck",
    "/give @user coins 10",
  ])("rechaza %s", (message) => {
    expect(parseGiveCommand(message).ok).toBe(false);
  });
});
