import { describe, expect, test } from "bun:test";
import {
  bestWeapon,
  buildShopSwordMenu,
  buildShopSwordTierList,
} from "./shop.menu";
import { getWeaponsByTier } from "./weapons.catalog";

const firstOf = (tier: Parameters<typeof getWeaponsByTier>[0]) =>
  getWeaponsByTier(tier)[0]!.id;

describe("sword shop", () => {
  test("un jugador nuevo ve solo el nivel 1, una línea por arma", () => {
    const text = buildShopSwordMenu([]);
    expect(text).toContain("Nivel 1");
    expect(text).toContain(
      "Comprá una espada de nivel 1 para desbloquear el nivel 2.",
    );
    expect(text).not.toContain("Nivel 2");
    expect(text).not.toContain(getWeaponsByTier(1)[0]!.description);
    expect(text.split("\n").length).toBeLessThan(25);
  });

  test("con una espada de nivel 1 pasa al nivel 2", () => {
    const text = buildShopSwordMenu([firstOf(1)]);
    expect(text).toContain("Nivel 2");
    expect(text).toContain("desbloquear el nivel 3");
    expect(text).toContain("`/shop sword 1`");
  });

  test("en el nivel 10 marca las que tiene y nombra la mejor", () => {
    const text = buildShopSwordMenu([firstOf(9), firstOf(10)]);
    expect(text).toContain("Nivel 10");
    expect(text).toContain("✅");
    expect(text).toContain(`La mejor espada es *${bestWeapon().name}*`);
    expect(text).not.toContain("desbloquear");
  });

  test("con la mejor espada ya no lista más", () => {
    const text = buildShopSwordMenu([bestWeapon().id]);
    expect(text).toContain("Tenés la mejor espada del juego");
    expect(text).not.toContain("/shop buy sword");
  });

  test("un nivel bloqueado no se lista", () => {
    const text = buildShopSwordTierList(4, [firstOf(1)]);
    expect(text).toContain("El nivel 4 está bloqueado");
    expect(text).toContain("desbloquear el nivel 3");
    expect(text).not.toContain(getWeaponsByTier(4)[0]!.name);
  });

  test("un nivel anterior se puede ver", () => {
    const text = buildShopSwordTierList(1, [firstOf(2)]);
    expect(text).toContain(getWeaponsByTier(1)[0]!.name);
  });
});
