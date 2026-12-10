import { describe, expect, test } from "bun:test";
import {
  WEAPONS,
  canBuyWeapon,
  getHighestUnlockedTier,
  getNextUnlockableWeapon,
  getWeaponById,
  getWeaponsByTier,
  type WeaponTier,
} from "./weapons.catalog";

describe("weapons catalog", () => {
  test("tiene exactamente 100 armas", () => {
    expect(WEAPONS).toHaveLength(100);
  });

  test("tiene 10 armas por cada nivel", () => {
    for (let tier = 1; tier <= 10; tier++) {
      expect(getWeaponsByTier(tier as WeaponTier)).toHaveLength(10);
    }
  });

  test("ids únicos", () => {
    const ids = WEAPONS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("precios positivos y crecientes por nivel (mínimo de cada tier)", () => {
    let previousMin = 0;
    for (let tier = 1; tier <= 10; tier++) {
      const prices = getWeaponsByTier(tier as WeaponTier).map((w) => w.price);
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      expect(min).toBeGreaterThan(previousMin);
      expect(max).toBeGreaterThanOrEqual(min);
      previousMin = max;
    }
  });

  test("nivel 1 va de 700 a 1,600 y el nivel 10 de 1,500,000 a 2,800,000", () => {
    const tier1 = getWeaponsByTier(1).map((w) => w.price);
    const tier2 = getWeaponsByTier(2).map((w) => w.price);
    const tier10 = getWeaponsByTier(10).map((w) => w.price);
    expect(Math.min(...tier1)).toBe(700);
    expect(Math.max(...tier1)).toBe(1_600);
    expect(Math.max(...tier2)).toBe(4_800);
    expect(Math.max(...tier2)).toBeGreaterThan(1_000 + 500);
    expect(Math.min(...tier10)).toBe(1_500_000);
    expect(Math.max(...tier10)).toBe(2_800_000);
  });

  test("getWeaponById encuentra la espada pináculo", () => {
    const sword = getWeaponById(
      "la-espada-del-infinito-sword-of-a-thousand-truths",
    );
    expect(sword?.tier).toBe(10);
    expect(sword?.price).toBe(2_800_000);
  });

  test("nivel 1 mínimo cabe en el saldo inicial de 1000", () => {
    const prices = getWeaponsByTier(1).map((w) => w.price);
    expect(Math.min(...prices)).toBeLessThan(1000);
  });

  test("desbloqueo por niveles: nivel 1 abierto y el siguiente al tener uno", () => {
    const first = "la-chancla-de-mama-cultura-pop-memes";
    const second = "pez-bofetada-holy-mackerel-team-fortress-2";
    const tier2 = getWeaponsByTier(2)[0]!.id;
    const tier3 = getWeaponsByTier(3)[0]!.id;
    const last = "la-espada-del-infinito-sword-of-a-thousand-truths";

    expect(getHighestUnlockedTier([])).toBe(1);
    expect(getNextUnlockableWeapon([])?.id).toBe(first);
    expect(canBuyWeapon([], first)).toBe(true);
    expect(canBuyWeapon([], second)).toBe(true);
    expect(canBuyWeapon([], tier2)).toBe(false);
    expect(canBuyWeapon([], last)).toBe(false);

    expect(canBuyWeapon([first], second)).toBe(true);
    expect(canBuyWeapon([first], first)).toBe(false);
    expect(canBuyWeapon([first], tier2)).toBe(true);
    expect(canBuyWeapon([first], tier3)).toBe(false);
    expect(getHighestUnlockedTier([first])).toBe(2);
  });
});
