import { describe, expect, test } from "bun:test";
import { DrugBuffTracker } from "../player/drug-buffs";
import {
  CasinoWinStreak,
  computeRevengeSteal,
  maybeCasinoRevenge,
  revengeChance,
  rollStealPercent,
  CASINO_REVENGE_MIN_STREAK,
} from "./casino-revenge";

describe("revengeChance", () => {
  test("0 antes de la racha mínima", () => {
    expect(revengeChance(CASINO_REVENGE_MIN_STREAK - 1)).toBe(0);
  });

  test("sube con la racha y nunca llega a 100%", () => {
    expect(revengeChance(3)).toBe(0);
    expect(revengeChance(4)).toBe(0);
    expect(revengeChance(5)).toBeCloseTo(0.2);
    expect(revengeChance(6)).toBeCloseTo(0.3);
    expect(revengeChance(10)).toBeCloseTo(0.7);
    expect(revengeChance(100)).toBeLessThan(1);
  });
});

describe("computeRevengeSteal", () => {
  test("1% de 1000 = 10", () => {
    expect(computeRevengeSteal(1000, 1)).toBe(10);
  });

  test("30% de 1000 = 300", () => {
    expect(computeRevengeSteal(1000, 30)).toBe(300);
  });

  test("mínimo 1 si hay balance", () => {
    expect(computeRevengeSteal(2, 1)).toBe(1);
  });

  test("0 si no hay balance", () => {
    expect(computeRevengeSteal(0, 30)).toBe(0);
  });
});

describe("rollStealPercent", () => {
  test("queda entre 1 y 30", () => {
    expect(rollStealPercent(() => 0)).toBe(1);
    expect(rollStealPercent(() => 0.999)).toBe(30);
  });
});

describe("CasinoWinStreak", () => {
  test("acumula wins y resetea en loss", () => {
    const streaks = new CasinoWinStreak();
    expect(streaks.recordWin("g", "u")).toBe(1);
    expect(streaks.recordWin("g", "u")).toBe(2);
    streaks.recordLoss("g", "u");
    expect(streaks.get("g", "u")).toBe(0);
  });

  test("cuenta la racha de cada jugador por separado", () => {
    const streaks = new CasinoWinStreak();
    expect(streaks.recordWin("g", "ana")).toBe(1);
    expect(streaks.recordWin("g", "luis")).toBe(1);
    expect(streaks.recordWin("g", "ana")).toBe(2);
    expect(streaks.get("g", "luis")).toBe(1);
    streaks.recordLoss("g", "ana");
    expect(streaks.get("g", "ana")).toBe(0);
    expect(streaks.get("g", "luis")).toBe(1);
  });
});

describe("maybeCasinoRevenge + tusi", () => {
  test("tusi bloquea la venganza del casino", async () => {
    const streakTracker = new CasinoWinStreak();
    streakTracker.recordWin("g", "u");
    streakTracker.recordWin("g", "u");

    const buffTracker = new DrugBuffTracker();
    buffTracker.activate("g", "u", "untouchable");

    const debit = async () => {
      throw new Error("no debería debitar");
    };

    const result = await maybeCasinoRevenge({
      groupJid: "g",
      userJid: "u",
      streakTracker,
      buffTracker,
      rng: () => 0,
      walletService: {
        findOrCreate: async () => ({ balance: 10_000 }),
        debit,
      } as never,
      casinoBankService: { deposit: async () => {} } as never,
    });

    expect(result).toBeNull();
    expect(streakTracker.get("g", "u")).toBe(3);
  });
});

describe("maybeCasinoRevenge racha mínima", () => {
  test("no sospecha antes de 5 victorias seguidas del mismo jugador", async () => {
    const streakTracker = new CasinoWinStreak();
    for (let i = 0; i < 3; i++) streakTracker.recordWin("g", "u");

    const result = await maybeCasinoRevenge({
      groupJid: "g",
      userJid: "u",
      streakTracker,
      rng: () => 0,
      walletService: {
        findOrCreate: async () => ({ balance: 10_000 }),
        debit: async () => {
          throw new Error("no debería debitar");
        },
      } as never,
      casinoBankService: { deposit: async () => {} } as never,
    });

    expect(result).toBeNull();
    expect(streakTracker.get("g", "u")).toBe(4);
  });
});
