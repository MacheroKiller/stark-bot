import { beforeEach, describe, expect, test } from "bun:test";
import {
  fakePlayerStore,
  playerFields,
} from "../PlayerService/player.fixtures";
import { FishingService } from "./fishing.service";

function setup() {
  const store = fakePlayerStore();
  return { ...store, fishing: new FishingService(store.players) };
}

const player = {
  whatsappId: "111",
  groupWhatsappId: "grupo-A",
  ...playerFields,
};

describe("FishingService enchant books", () => {
  const books = [{ id: "book-lure-1", qty: 2 }];
  let store: ReturnType<typeof setup>;

  beforeEach(() => {
    store = setup();
    store.findOneAndUpdate.mockResolvedValueOnce({
      ...player,
      inventory: { ...player.inventory, enchantBooks: books },
      hasAnvil: true,
      fishingXp: 100,
    });
  });

  test("aplicar gasta libro y XP y fija el nivel en una sola escritura", async () => {
    await store.fishing.applyEnchantBook("grupo-A", "111", {
      id: "book-lure-1",
      kind: "lure",
      level: 1,
      xpCost: 20,
    });

    const [filter, update] = store.findOneAndUpdate.mock.calls[1]!;
    expect(filter).toEqual({
      whatsappId: "111",
      groupWhatsappId: "grupo-A",
      fishingXp: { $gte: 20 },
      "rodEnchantments.lure": { $lt: 1 },
      "inventory.enchantBooks": books,
    });
    expect(update).toEqual({
      $set: {
        "inventory.enchantBooks": [{ id: "book-lure-1", qty: 1 }],
        "rodEnchantments.lure": 1,
      },
      $inc: { fishingXp: -20 },
    });
  });

  test("combinar cambia dos libros por uno mejor", async () => {
    await store.fishing.combineEnchantBooks("grupo-A", "111", {
      fromId: "book-lure-1",
      qty: 2,
      toId: "book-lure-2",
      xpCost: 20,
    });

    expect(store.findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { "inventory.enchantBooks": [{ id: "book-lure-2", qty: 1 }] },
      $inc: { fishingXp: -20 },
    });
  });

  test("sin libros suficientes no escribe nada", async () => {
    const result = await store.fishing.combineEnchantBooks("grupo-A", "111", {
      fromId: "book-lure-2",
      qty: 2,
      toId: "book-lure-3",
      xpCost: 45,
    });

    expect(result).toBeNull();
    expect(store.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("FishingService rod", () => {
  test("setFishingRodWithEnchants guarda luck/lure en la misma escritura", async () => {
    const { findOneAndUpdate, fishing } = setup();
    findOneAndUpdate
      .mockResolvedValueOnce(player)
      .mockResolvedValueOnce(player);

    await fishing.setFishingRodWithEnchants(
      "grupo-A",
      "111",
      { id: "rod-netherite", name: "Caña de netherite" },
      { luckOfTheSea: 3, lure: 2 },
    );

    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: {
        "inventory.fishingRod": {
          id: "rod-netherite",
          name: "Caña de netherite",
        },
        rodEnchantments: { luckOfTheSea: 3, lure: 2 },
      },
    });
  });

  test("setFishingRod limpia los encantamientos", async () => {
    const { findOneAndUpdate, fishing } = setup();
    findOneAndUpdate
      .mockResolvedValueOnce(player)
      .mockResolvedValueOnce(player);

    await fishing.setFishingRod("grupo-A", "111", {
      id: "rod-gold",
      name: "Caña de oro",
    });

    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: {
        "inventory.fishingRod": { id: "rod-gold", name: "Caña de oro" },
        rodEnchantments: { luckOfTheSea: 0, lure: 0 },
      },
    });
  });
});

describe("FishingService loot", () => {
  test("removeFishLoot sin cantidad suficiente devuelve null", async () => {
    const { findOneAndUpdate, fishing } = setup();
    findOneAndUpdate.mockResolvedValueOnce({
      ...player,
      inventory: { ...player.inventory, fish: [{ id: "cod", qty: 1 }] },
    });

    const result = await fishing.removeFishLoot("grupo-A", "111", "cod", 2);

    expect(result).toBeNull();
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  test("clearFishLoot devuelve lo que había y vacía la bolsa", async () => {
    const { findOneAndUpdate, fishing } = setup();
    const fish = [{ id: "cod", qty: 3 }];
    findOneAndUpdate
      .mockResolvedValueOnce({
        ...player,
        inventory: { ...player.inventory, fish },
      })
      .mockResolvedValueOnce(player);

    const { removed } = await fishing.clearFishLoot("grupo-A", "111");

    expect(removed).toEqual(fish);
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { "inventory.fish": [] },
    });
  });

  test("addFishingXp devuelve el total nuevo", async () => {
    const { findOneAndUpdate, fishing } = setup();
    findOneAndUpdate
      .mockResolvedValueOnce(player)
      .mockResolvedValueOnce({ ...player, fishingXp: 12 });

    const result = await fishing.addFishingXp("grupo-A", "111", 5);

    expect(result).toMatchObject({ gained: 5, total: 12 });
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $inc: { fishingXp: 5 },
    });
  });
});
