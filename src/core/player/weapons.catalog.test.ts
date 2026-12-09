import { describe, expect, test } from "bun:test";
import {
  WEAPONS,
  canBuyWeapon,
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

  test("getWeaponById encuentra la espada pináculo", () => {
    const sword = getWeaponById(
      "la-espada-del-infinito-sword-of-a-thousand-truths",
    );
    expect(sword?.tier).toBe(10);
    expect(sword?.price).toBe(50_000_000_000);
  });

  test("nivel 1 mínimo supera el join bonus de 1000", () => {
    const prices = getWeaponsByTier(1).map((w) => w.price);
    expect(Math.min(...prices)).toBeGreaterThan(1000);
  });

  test("compra progresiva: solo la siguiente del catálogo", () => {
    const first = "la-chancla-de-mama-cultura-pop-memes";
    const second = "pez-bofetada-holy-mackerel-team-fortress-2";
    const last = "la-espada-del-infinito-sword-of-a-thousand-truths";

    expect(getNextUnlockableWeapon([])?.id).toBe(first);
    expect(canBuyWeapon([], first)).toBe(true);
    expect(canBuyWeapon([], second)).toBe(false);

    expect(canBuyWeapon([first], second)).toBe(true);
    expect(canBuyWeapon([first], last)).toBe(false);
  });
});
