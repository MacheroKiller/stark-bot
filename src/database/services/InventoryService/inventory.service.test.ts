import { describe, expect, test } from "bun:test";
import {
  fakePlayerStore,
  playerFields,
} from "../PlayerService/player.fixtures";
import { InventoryService } from "./inventory.service";

function setup() {
  const store = fakePlayerStore();
  return { ...store, inventory: new InventoryService(store.players) };
}

const player = { whatsappId: "u", groupWhatsappId: "g", ...playerFields };

describe("InventoryService luxuries", () => {
  test("addLuxury no duplica un id", async () => {
    const { findOne, findOneAndUpdate, inventory } = setup();
    findOne.mockResolvedValueOnce({
      ...player,
      ownedLuxuryIds: ["r1"],
    });

    const result = await inventory.addLuxury("g", "u", "r1");

    expect(result).toBeNull();
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("addLuxury hace $addToSet si no lo tiene", async () => {
    const { findOne, findOneAndUpdate, inventory } = setup();
    findOne.mockResolvedValueOnce(player);
    findOneAndUpdate.mockResolvedValueOnce({
      ...player,
      ownedLuxuryIds: ["r1"],
    });

    const result = await inventory.addLuxury("g", "u", "r1");

    expect(result?.ownedLuxuryIds).toEqual(["r1"]);
    expect(findOneAndUpdate.mock.calls[0]![0]).toEqual({
      whatsappId: "u",
      groupWhatsappId: "g",
      ownedLuxuryIds: { $ne: "r1" },
    });
    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $addToSet: { ownedLuxuryIds: "r1" },
    });
  });

  test("removeLuxury hace $pull", async () => {
    const { findOne, findOneAndUpdate, inventory } = setup();
    findOne.mockResolvedValueOnce({ ...player, ownedLuxuryIds: ["r1"] });
    findOneAndUpdate.mockResolvedValueOnce(player);

    await inventory.removeLuxury("g", "u", "r1");

    expect(findOneAndUpdate.mock.calls[0]![0]).toEqual({
      whatsappId: "u",
      groupWhatsappId: "g",
      ownedLuxuryIds: "r1",
    });
    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $pull: { ownedLuxuryIds: "r1" },
    });
  });
});

describe("InventoryService consumables", () => {
  test("addPotion suma al stack existente", async () => {
    const { findOne, findOneAndUpdate, inventory } = setup();
    findOne.mockResolvedValueOnce({
      ...player,
      inventory: {
        ...player.inventory,
        potions: [{ id: "p1", qty: 1 }],
      },
    });
    findOneAndUpdate.mockResolvedValueOnce(player);

    await inventory.addPotion("g", "u", "p1", 2);

    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: { "inventory.potions": [{ id: "p1", qty: 3 }] },
    });
  });

  test("consumeDrug sin la droga no escribe nada", async () => {
    const { findOne, findOneAndUpdate, inventory } = setup();
    findOne.mockResolvedValueOnce(player);

    const result = await inventory.consumeDrug("g", "u", "d1");

    expect(result).toBeNull();
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("rechaza cantidades inválidas", async () => {
    const { inventory } = setup();

    await expect(inventory.addDrug("g", "u", "d1", 0)).rejects.toThrow(
      "Invalid drugs qty",
    );
  });
});
