import { describe, expect, test } from "bun:test";
import {
  fakePlayerStore,
  playerFields,
} from "../PlayerService/player.fixtures";
import { CombatService } from "./combat.service";

function setup() {
  const store = fakePlayerStore();
  return { ...store, combat: new CombatService(store.players) };
}

const player = { whatsappId: "u", groupWhatsappId: "g", ...playerFields };

describe("CombatService", () => {
  test("damageHp al llegar a 0 inicia regeneración hasta el siguiente día", async () => {
    const { findOne, findOneAndUpdate, combat } = setup();
    findOne.mockResolvedValueOnce({ ...player, hp: 1 });
    findOneAndUpdate.mockResolvedValueOnce({ ...player, hp: 0 });

    const result = await combat.damageHp(
      "g",
      "u",
      1,
      new Date("2026-12-10T15:00:00-05:00"),
    );

    expect(result.hp).toBe(0);
    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: {
        hp: 0,
        hpRegenFrom: new Date("2026-12-10T15:00:00-05:00"),
        hpRegenUntil: new Date("2026-12-11T00:00:00-05:00"),
        hpRegenStartHp: 0,
      },
    });
  });

  test("healHp hasta el máximo corta la regeneración", async () => {
    const { findOne, findOneAndUpdate, combat } = setup();
    findOne.mockResolvedValueOnce({ ...player, hp: 95 });
    findOneAndUpdate.mockResolvedValueOnce({ ...player, hp: 100 });

    await combat.healHp("g", "u", 10);

    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: { hp: 100 },
      $unset: { hpRegenUntil: "", hpRegenFrom: "", hpRegenStartHp: "" },
    });
  });

  test("equipWeapon guarda el id del arma y la desbloquea", async () => {
    const { findOne, findOneAndUpdate, combat } = setup();
    findOne.mockResolvedValueOnce(player);
    findOneAndUpdate.mockResolvedValueOnce(player);

    await combat.equipWeapon("g", "u", "w1");

    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: { equippedWeaponId: "w1" },
      $addToSet: { ownedWeaponIds: "w1" },
    });
  });

  test("rechaza daño inválido sin tocar la base", async () => {
    const { findOneAndUpdate, combat } = setup();

    await expect(combat.damageHp("g", "u", 0)).rejects.toThrow(
      "Invalid damage amount",
    );
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });
});
