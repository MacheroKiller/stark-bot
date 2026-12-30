import { describe, expect, test } from "bun:test";
import { fakePlayerStore, playerFields } from "./player.fixtures";

const emptyInventory = {
  potions: [],
  drugs: [],
  fish: [],
  enchantBooks: [],
  fishingRod: null,
};

describe("PlayerService.findOrCreatePlayer", () => {
  test("crea el jugador con hp 100 e inventario de mano vacío", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    const created = {
      whatsappId: "123",
      groupWhatsappId: "456",
      isAdmin: false,
      totalMessagesSent: 0,
      ...playerFields,
    };
    findOneAndUpdate.mockResolvedValueOnce(created);

    const result = await players.findOrCreatePlayer("456", "123");

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123", groupWhatsappId: "456" },
      {
        $setOnInsert: {
          whatsappId: "123",
          groupWhatsappId: "456",
          isAdmin: false,
          ...playerFields,
          totalMessagesSent: 0,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    expect(result).toEqual(created);
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  test("backfilla hp e inventory en usuarios legacy", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    const legacy = {
      whatsappId: "123",
      groupWhatsappId: "456",
      isAdmin: false,
      totalMessagesSent: 10,
    };
    const patched = { ...legacy, ...playerFields };
    findOneAndUpdate
      .mockResolvedValueOnce(legacy)
      .mockResolvedValueOnce(patched);

    const result = await players.findOrCreatePlayer("456", "123");

    expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(findOneAndUpdate.mock.calls[1]).toEqual([
      { whatsappId: "123", groupWhatsappId: "456" },
      { $set: { ...playerFields, inventory: emptyInventory } },
      { returnDocument: "after" },
    ]);
    expect(result).toEqual(patched);
  });

  test("solo completa las bolsas que faltan", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    const {
      fish: _fish,
      fishingRod: _rod,
      ...partialInventory
    } = playerFields.inventory;
    findOneAndUpdate
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
        inventory: partialInventory,
      })
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
      });

    await players.findOrCreatePlayer("g", "u");

    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { "inventory.fish": [], "inventory.fishingRod": null },
    });
  });

  test("pasa el arma de la mano vieja a equippedWeaponId", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    const { equippedWeaponId: _none, ...withoutWeaponId } = playerFields;
    findOneAndUpdate
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...withoutWeaponId,
        inventory: {
          ...playerFields.inventory,
          hand: [{ id: "w1", name: "Nombre viejo" }],
        },
      })
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
        equippedWeaponId: "w1",
      });

    const result = await players.findOrCreatePlayer("g", "u");

    expect(result.equippedWeaponId).toBe("w1");
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { equippedWeaponId: "w1" },
      $unset: { "inventory.hand": "" },
    });
  });

  test("restaura la vida al pasar el siguiente día", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    findOneAndUpdate
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
        hp: 20,
        hpRegenUntil: new Date("2020-01-01T00:00:00-05:00"),
        hpRegenFrom: new Date("2019-12-31T12:00:00-05:00"),
        hpRegenStartHp: 0,
      })
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
        hp: 100,
      });

    const result = await players.findOrCreatePlayer("g", "u");

    expect(result.hp).toBe(100);
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { hp: 100 },
      $unset: { hpRegenUntil: "", hpRegenFrom: "", hpRegenStartHp: "" },
    });
  });
});

describe("PlayerService updates", () => {
  test("updateIf suma la condición al filtro del jugador", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    findOneAndUpdate.mockResolvedValueOnce(null);

    const result = await players.updateIf(
      "g",
      "u",
      { fishingXp: { $gte: 5 } },
      { $inc: { fishingXp: -5 } },
    );

    expect(result).toBeNull();
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "u", groupWhatsappId: "g", fishingXp: { $gte: 5 } },
      { $inc: { fishingXp: -5 } },
      { returnDocument: "after" },
    );
  });

  test("update falla si el jugador no existe", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    findOneAndUpdate.mockResolvedValueOnce(null);

    await expect(
      players.update("g", "u", { $set: { hasAnvil: true } }, "setHasAnvil"),
    ).rejects.toThrow("Failed to setHasAnvil");
  });
});
