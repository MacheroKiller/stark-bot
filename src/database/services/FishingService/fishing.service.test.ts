import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Collection } from "mongodb";
import type { FishingProfile } from "../../interfaces/fishing-profile.interface";
import type { User } from "../../interfaces/user.interface";
import { FishingService } from "./fishing.service";

const GROUP = "grupo-A";
const USER = "111";

function profile(overrides: Partial<FishingProfile> = {}): FishingProfile {
  return {
    _id: "p1" as never,
    groupWhatsappId: GROUP,
    whatsappId: USER,
    rodId: null,
    rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    hasAnvil: false,
    xp: 0,
    fish: [],
    enchantBooks: [],
    ...overrides,
  };
}

function setup() {
  const profiles = {
    findOne: mock(),
    findOneAndUpdate: mock(),
    updateOne: mock(),
    deleteOne: mock(),
  };
  const users = { findOne: mock(), updateOne: mock() };
  const fishing = new FishingService(
    () => profiles as unknown as Collection<FishingProfile>,
    () => users as unknown as Collection<User>,
  );
  return { profiles, users, fishing };
}

describe("FishingService.getProfile", () => {
  test("devuelve el perfil guardado sin tocar el usuario", async () => {
    const { profiles, users, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(profile({ xp: 7 }));

    const result = await fishing.getProfile(GROUP, USER);

    expect(result.xp).toBe(7);
    expect(users.findOne).not.toHaveBeenCalled();
  });

  test("migra los campos viejos del usuario y los borra de ahí", async () => {
    const { profiles, users, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce({
      _id: "u1",
      inventory: {
        fish: [{ id: "cod", qty: 3 }],
        enchantBooks: [{ id: "book-lure-1", qty: 1 }],
        fishingRod: { id: "rod-gold", name: "Nombre viejo" },
      },
      rodEnchantments: { luckOfTheSea: 2, lure: 1 },
      hasAnvil: true,
      fishingXp: 40,
    });
    profiles.findOneAndUpdate.mockImplementationOnce(
      async (_filter, update) => update.$setOnInsert,
    );

    const result = await fishing.getProfile(GROUP, USER);

    expect(result).toEqual({
      groupWhatsappId: GROUP,
      whatsappId: USER,
      rodId: "rod-gold",
      rodEnchantments: { luckOfTheSea: 2, lure: 1 },
      hasAnvil: true,
      xp: 40,
      fish: [{ id: "cod", qty: 3 }],
      enchantBooks: [{ id: "book-lure-1", qty: 1 }],
    });
    expect(profiles.findOneAndUpdate.mock.calls[0]![2]).toEqual({
      upsert: true,
      returnDocument: "after",
    });
    expect(users.updateOne).toHaveBeenCalledWith(
      { _id: "u1" },
      {
        $unset: {
          "inventory.fish": "",
          "inventory.enchantBooks": "",
          "inventory.fishingRod": "",
          rodEnchantments: "",
          hasAnvil: "",
          fishingXp: "",
        },
      },
    );
  });

  test("un usuario sin pesca vieja recibe un perfil vacío y no se modifica", async () => {
    const { profiles, users, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce({ _id: "u1", inventory: {} });
    profiles.findOneAndUpdate.mockImplementationOnce(
      async (_filter, update) => update.$setOnInsert,
    );

    const result = await fishing.getProfile(GROUP, USER);

    expect(result).toMatchObject({ rodId: null, xp: 0, fish: [] });
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  test("descarta datos viejos inválidos", async () => {
    const { profiles, users, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce({
      _id: "u1",
      inventory: { fish: [{ id: "cod", qty: 0 }, { qty: 2 }], fishingRod: 5 },
      rodEnchantments: { luckOfTheSea: 9, lure: -1 },
      fishingXp: "mucho",
    });
    profiles.findOneAndUpdate.mockImplementationOnce(
      async (_filter, update) => update.$setOnInsert,
    );

    const result = await fishing.getProfile(GROUP, USER);

    expect(result).toMatchObject({
      rodId: null,
      rodEnchantments: { luckOfTheSea: 3, lure: 0 },
      xp: 0,
      fish: [],
    });
  });
});

describe("FishingService enchant books", () => {
  const books = [{ id: "book-lure-1", qty: 2 }];
  let store: ReturnType<typeof setup>;

  beforeEach(() => {
    store = setup();
    store.profiles.findOne.mockResolvedValueOnce(
      profile({ enchantBooks: books, hasAnvil: true, xp: 100 }),
    );
  });

  test("aplicar gasta libro y XP y fija el nivel en una sola escritura", async () => {
    await store.fishing.applyEnchantBook(GROUP, USER, {
      id: "book-lure-1",
      kind: "lure",
      level: 1,
      xpCost: 20,
    });

    const [filter, update] = store.profiles.findOneAndUpdate.mock.calls[0]!;
    expect(filter).toEqual({
      groupWhatsappId: GROUP,
      whatsappId: USER,
      xp: { $gte: 20 },
      "rodEnchantments.lure": { $lt: 1 },
      enchantBooks: books,
    });
    expect(update).toEqual({
      $set: {
        enchantBooks: [{ id: "book-lure-1", qty: 1 }],
        "rodEnchantments.lure": 1,
      },
      $inc: { xp: -20 },
    });
  });

  test("combinar cambia dos libros por uno mejor", async () => {
    await store.fishing.combineEnchantBooks(GROUP, USER, {
      fromId: "book-lure-1",
      qty: 2,
      toId: "book-lure-2",
      xpCost: 20,
    });

    expect(store.profiles.findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: { enchantBooks: [{ id: "book-lure-2", qty: 1 }] },
      $inc: { xp: -20 },
    });
  });

  test("sin libros suficientes no escribe nada", async () => {
    const result = await store.fishing.combineEnchantBooks(GROUP, USER, {
      fromId: "book-lure-2",
      qty: 2,
      toId: "book-lure-3",
      xpCost: 45,
    });

    expect(result).toBeNull();
    expect(store.profiles.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe("FishingService rod, loot and XP", () => {
  test("setFishingRod guarda el id y limpia los encantamientos", async () => {
    const { profiles, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(profile());
    profiles.findOneAndUpdate.mockResolvedValueOnce(profile());

    await fishing.setFishingRod(GROUP, USER, "rod-gold");

    expect(profiles.findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: {
        rodId: "rod-gold",
        rodEnchantments: { luckOfTheSea: 0, lure: 0 },
      },
    });
  });

  test("setFishingRodWithEnchants guarda luck/lure en la misma escritura", async () => {
    const { profiles, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(profile());
    profiles.findOneAndUpdate.mockResolvedValueOnce(profile());

    await fishing.setFishingRodWithEnchants(GROUP, USER, "rod-netherite", {
      luckOfTheSea: 3,
      lure: 2,
    });

    expect(profiles.findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: {
        rodId: "rod-netherite",
        rodEnchantments: { luckOfTheSea: 3, lure: 2 },
      },
    });
  });

  test("removeFishLoot sin cantidad suficiente devuelve null", async () => {
    const { profiles, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(
      profile({ fish: [{ id: "cod", qty: 1 }] }),
    );

    const result = await fishing.removeFishLoot(GROUP, USER, "cod", 2);

    expect(result).toBeNull();
    expect(profiles.findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("clearFishLoot devuelve lo que había y vacía la bolsa", async () => {
    const { profiles, fishing } = setup();
    const fish = [{ id: "cod", qty: 3 }];
    profiles.findOne.mockResolvedValueOnce(profile({ fish }));
    profiles.findOneAndUpdate.mockResolvedValueOnce(profile());

    const { removed } = await fishing.clearFishLoot(GROUP, USER);

    expect(removed).toEqual(fish);
    expect(profiles.findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $set: { fish: [] },
    });
  });

  test("addFishingXp devuelve el total nuevo", async () => {
    const { profiles, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(profile());
    profiles.findOneAndUpdate.mockResolvedValueOnce(profile({ xp: 12 }));

    const result = await fishing.addFishingXp(GROUP, USER, 5);

    expect(result).toMatchObject({ gained: 5, total: 12 });
    expect(profiles.findOneAndUpdate.mock.calls[0]![1]).toEqual({
      $inc: { xp: 5 },
    });
  });
});

describe("FishingService.rekeyProfile", () => {
  const LID = "999@lid";
  const PN = "573000000001@s.whatsapp.net";

  test("sin datos bajo el LID no hace nada", async () => {
    const { profiles, users, fishing } = setup();
    profiles.findOne.mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce(null);

    await fishing.rekeyProfile(GROUP, LID, PN);

    expect(profiles.updateOne).not.toHaveBeenCalled();
    expect(profiles.deleteOne).not.toHaveBeenCalled();
  });

  test("si solo existe el LID, lo renombra", async () => {
    const { profiles, users, fishing } = setup();
    profiles.findOne
      .mockResolvedValueOnce(profile({ _id: "lid" as never, whatsappId: LID }))
      .mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce(null);

    await fishing.rekeyProfile(GROUP, LID, PN);

    expect(profiles.updateOne).toHaveBeenCalledWith(
      { _id: "lid" },
      { $set: { whatsappId: PN } },
    );
  });

  test("si existen los dos, los une en el teléfono y borra el LID", async () => {
    const { profiles, fishing } = setup();
    profiles.findOne
      .mockResolvedValueOnce(
        profile({
          _id: "lid" as never,
          whatsappId: LID,
          rodId: "rod-wood",
          xp: 10,
          fish: [{ id: "cod", qty: 2 }],
          rodEnchantments: { luckOfTheSea: 1, lure: 0 },
        }),
      )
      .mockResolvedValueOnce(
        profile({
          _id: "pn" as never,
          whatsappId: PN,
          hasAnvil: true,
          xp: 3,
          fish: [{ id: "salmon", qty: 1 }],
          rodEnchantments: { luckOfTheSea: 0, lure: 2 },
        }),
      );

    await fishing.rekeyProfile(GROUP, LID, PN);

    expect(profiles.updateOne).toHaveBeenCalledWith(
      { _id: "pn" },
      {
        $set: {
          rodId: "rod-wood",
          rodEnchantments: { luckOfTheSea: 1, lure: 2 },
          hasAnvil: true,
          xp: 10,
          fish: [
            { id: "salmon", qty: 1 },
            { id: "cod", qty: 2 },
          ],
          enchantBooks: [],
        },
      },
    );
    expect(profiles.deleteOne).toHaveBeenCalledWith({ _id: "lid" });
  });
});
