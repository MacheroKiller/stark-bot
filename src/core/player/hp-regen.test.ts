import { describe, expect, test } from "bun:test";
import {
  canFight,
  combatReadyAt,
  formatWait,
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

describe("combate tras quedar sin vida", () => {
  const now = new Date("2026-12-30T12:00:00-05:00");
  const ko = (hp: number) => ({
    hp,
    hpRegenFrom: new Date("2026-12-30T00:00:00-05:00"),
    hpRegenUntil: new Date("2026-12-31T00:00:00-05:00"),
    hpRegenStartHp: 0,
  });

  test("con 0 HP o regenerando bajo 30 HP no pelea", () => {
    expect(canFight({ hp: 0 }, now)).toBe(false);
    expect(canFight(ko(29.9), now)).toBe(false);
  });

  test("con 30 HP vuelve, y sin regenerar pelea con cualquier vida", () => {
    expect(canFight(ko(30), now)).toBe(true);
    expect(canFight({ hp: 5 }, now)).toBe(true);
  });

  test("calcula cuándo llega a 30 HP regenerando", () => {
    // 0 → 100 in 24 h: 30 HP after 7 h 12 min, i.e. 07:12.
    const at = combatReadyAt(ko(10), now)!;
    expect(at.toISOString()).toBe("2026-12-30T12:12:00.000Z");
    expect(combatReadyAt(ko(30), now)).toBeNull();
  });

  test("formatea la espera", () => {
    expect(formatWait(30_000)).toBe("1 min");
    expect(formatWait(0)).toBe("menos de 1 min");
    expect(formatWait(2 * 3_600_000 + 15 * 60_000)).toBe("2 h 15 min");
    expect(formatWait(3_600_000)).toBe("1 h");
  });
});
