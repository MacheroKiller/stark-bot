import { describe, expect, test } from "bun:test";
import {
  isHpRegenerating,
  nextDayStartInBogota,
  regeneratedHp,
} from "./hp-regen";
import { startOfDayInBogota } from "../../database/services/WalletService/wallet.service";

describe("nextDayStartInBogota", () => {
  test("apunta al inicio del día siguiente en Bogotá", () => {
    const now = new Date("2026-12-10T15:00:00-05:00");
    const next = nextDayStartInBogota(now);
    expect(next.getTime()).toBe(
      startOfDayInBogota(now).getTime() + 24 * 60 * 60 * 1000,
    );
    expect(next.toISOString()).toBe(
      new Date("2026-12-11T00:00:00-05:00").toISOString(),
    );
  });
});

describe("regeneratedHp", () => {
  const from = new Date("2026-12-10T00:00:00-05:00");
  const until = new Date("2026-12-11T00:00:00-05:00");

  test("empieza en la vida guardada", () => {
    expect(regeneratedHp(0, from, until, from)).toBe(0);
  });

  test("va a mitad de camino a mitad del plazo", () => {
    const mid = new Date("2026-12-10T12:00:00-05:00");
    expect(regeneratedHp(0, from, until, mid)).toBe(50);
  });

  test("queda en vida completa al llegar el siguiente día", () => {
    expect(regeneratedHp(0, from, until, until)).toBe(100);
    expect(
      regeneratedHp(40, from, until, new Date("2026-12-11T01:00:00-05:00")),
    ).toBe(100);
  });
});

describe("isHpRegenerating", () => {
  test("es verdadero solo antes del corte", () => {
    const until = new Date("2026-12-11T00:00:00-05:00");
    expect(isHpRegenerating(until, new Date("2026-12-10T23:00:00-05:00"))).toBe(
      true,
    );
    expect(isHpRegenerating(until, until)).toBe(false);
    expect(isHpRegenerating(null)).toBe(false);
  });
});
