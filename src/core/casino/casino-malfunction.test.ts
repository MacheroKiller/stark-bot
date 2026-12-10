import { describe, expect, test } from "bun:test";
import {
  MACHINE_MALFUNCTION_CHANCE,
  MACHINE_MALFUNCTION_MULTIPLIER,
  machineMalfunctionHits,
  maybeMachineMalfunction,
} from "./casino-malfunction";

describe("machineMalfunctionHits", () => {
  test("es una probabilidad pequeña", () => {
    expect(MACHINE_MALFUNCTION_CHANCE).toBe(0.05);
    expect(machineMalfunctionHits(() => 0)).toBe(true);
    expect(machineMalfunctionHits(() => MACHINE_MALFUNCTION_CHANCE)).toBe(
      false,
    );
  });
});

describe("maybeMachineMalfunction", () => {
  test("no paga si la tirada falla", async () => {
    const result = await maybeMachineMalfunction({
      groupJid: "g",
      userJid: "u",
      gameId: "coinflip",
      wonAmount: 100,
      rng: () => 0.5,
      walletService: {
        credit: async () => {
          throw new Error("no debería acreditar");
        },
      } as never,
      casinoBankService: {
        debitForGame: async () => {
          throw new Error("no debería debitar");
        },
      } as never,
    });
    expect(result).toBeNull();
  });

  test("paga el doble extra para dejar x3 de lo ganado", async () => {
    let credited = 0;
    let debited = 0;
    const result = await maybeMachineMalfunction({
      groupJid: "g",
      userJid: "u",
      gameId: "blackjack",
      wonAmount: 100,
      rng: () => 0,
      walletService: {
        credit: async (_group: string, _user: string, amount: number) => {
          credited = amount;
          return { balance: 1_000 };
        },
      } as never,
      casinoBankService: {
        debitForGame: async (_game: string, amount: number) => {
          debited = amount;
        },
      } as never,
    });

    expect(credited).toBe(200);
    expect(debited).toBe(200);
    expect(result?.totalWon).toBe(100 * MACHINE_MALFUNCTION_MULTIPLIER);
    expect(result?.extra).toBe(200);
  });
});
