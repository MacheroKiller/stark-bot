import { describe, expect, test } from "bun:test";
import { parseBjCommand } from "./bj.parse";

describe("parseBjCommand", () => {
  test("lee el monto", () => {
    expect(parseBjCommand("/bj 100")).toEqual({
      ok: true,
      kind: "bet",
      amount: 100,
    });
  });

  test("lee hit y stand", () => {
    expect(parseBjCommand("/bj hit")).toEqual({ ok: true, kind: "hit" });
    expect(parseBjCommand("/bj stand")).toEqual({ ok: true, kind: "stand" });
  });

  test("rechaza monto inválido", () => {
    expect(parseBjCommand("/bj 0").ok).toBe(false);
    expect(parseBjCommand("/bj").ok).toBe(false);
    expect(parseBjCommand("/bj 10 20").ok).toBe(false);
  });
});
