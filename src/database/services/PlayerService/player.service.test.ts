import { describe, expect, test } from "bun:test";
import { fakePlayerStore, playerFields } from "./player.fixtures";

const GROUP = "g";
const USER = "u";
const player = { whatsappId: USER, groupWhatsappId: GROUP, ...playerFields };
const insertedAs = async (_filter: unknown, update: any) => update.$setOnInsert;

describe("PlayerService.findOrCreatePlayer", () => {
  test("devuelve el perfil guardado sin mirar el usuario", async () => {
    const { findOne, findOneAndUpdate, users, players } = fakePlayerStore();
    findOne.mockResolvedValueOnce({ ...player, hp: 70 });

    const result = await players.findOrCreatePlayer(GROUP, USER);

    expect(result.hp).toBe(70);
    expect(users.findOne).not.toHaveBeenCalled();
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("crea un perfil nuevo con hp 100 y bolsas vacías", async () => {
    const { findOneAndUpdate, users, players } = fakePlayerStore();
    users.findOne.mockResolvedValueOnce(null);
    findOneAndUpdate.mockImplementationOnce(insertedAs);

    const result = await players.findOrCreatePlayer(GROUP, USER);

    expect(result).toEqual(player);
    expect(findOneAndUpdate.mock.calls[0]![0]).toEqual({
      groupWhatsappId: GROUP,
      whatsappId: USER,
    });
    expect(findOneAndUpdate.mock.calls[0]![2]).toEqual({
      upsert: true,
      returnDocument: "after",
    });
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  test("migra los campos viejos del usuario y los borra de ahí", async () => {
    const { findOneAndUpdate, users, players } = fakePlayerStore();
    users.findOne.mockResolvedValueOnce({
      _id: "u1",
      hp: 40,
      inventory: { potions: [{ id: "p1", qty: 2 }], drugs: [] },
      equippedWeaponId: "w2",
      ownedWeaponIds: ["w1", "w2"],
      ownedLuxuryIds: ["r1"],
    });
    findOneAndUpdate.mockImplementationOnce(insertedAs);

    const result = await players.findOrCreatePlayer(GROUP, USER);

    expect(result).toEqual({
      ...player,
      hp: 40,
      inventory: { potions: [{ id: "p1", qty: 2 }], drugs: [] },
      equippedWeaponId: "w2",
      ownedWeaponIds: ["w1", "w2"],
      ownedLuxuryIds: ["r1"],
    });
    expect(users.updateOne).toHaveBeenCalledWith(
      { _id: "u1" },
      {
        $unset: {
          hp: "",
          hpRegenUntil: "",
          hpRegenFrom: "",
          hpRegenStartHp: "",
          inventory: "",
          equippedWeaponId: "",
          ownedWeaponIds: "",
          ownedLuxuryIds: "",
        },
      },
    );
  });

  test("un arma null del formato viejo no se guarda en el perfil", async () => {
    const { findOneAndUpdate, users, players } = fakePlayerStore();
    users.findOne.mockResolvedValueOnce({
      _id: "u1",
      hp: 100,
      inventory: { potions: [{ id: "p1", qty: 1 }], drugs: [] },
      equippedWeaponId: null,
      ownedWeaponIds: [],
      ownedLuxuryIds: [],
    });
    findOneAndUpdate.mockImplementationOnce(insertedAs);

    const result = await players.findOrCreatePlayer(GROUP, USER);

    expect(result).not.toHaveProperty("equippedWeaponId");
  });

  test("datos viejos sin jugar solo se borran del usuario", async () => {
    const { findOneAndUpdate, users, players } = fakePlayerStore();
    users.findOne.mockResolvedValueOnce({
      _id: "u1",
      ...playerFields,
      equippedWeaponId: null,
    });

    expect(await players.findPlayer(GROUP, USER)).toBeNull();
    expect(users.updateOne).toHaveBeenCalledTimes(1);
    expect(findOneAndUpdate).not.toHaveBeenCalled();

    // Playing later creates a fresh profile.
    users.findOne.mockResolvedValueOnce({ _id: "u1" });
    findOneAndUpdate.mockImplementationOnce(insertedAs);
    expect(await players.findOrCreatePlayer(GROUP, USER)).toEqual(player);
  });

  test("descarta datos viejos inválidos", async () => {
    const { findOneAndUpdate, users, players } = fakePlayerStore();
    users.findOne.mockResolvedValueOnce({
      _id: "u1",
      hp: 250,
      inventory: { potions: [{ id: "p1", qty: 0 }, { qty: 3 }], drugs: "x" },
      ownedWeaponIds: ["w1", 7, "w1"],
    });
    findOneAndUpdate.mockImplementationOnce(insertedAs);

    const result = await players.findPlayer(GROUP, USER);

    expect(result).toEqual({ ...player, ownedWeaponIds: ["w1"] });
  });

  test("restaura la vida al pasar el siguiente día", async () => {
    const { findOne, findOneAndUpdate, players } = fakePlayerStore();
    findOne.mockResolvedValueOnce({
      ...player,
      hp: 20,
      hpRegenUntil: new Date("2020-01-01T00:00:00-05:00"),
      hpRegenFrom: new Date("2019-12-31T12:00:00-05:00"),
      hpRegenStartHp: 0,
    });
    findOneAndUpdate.mockResolvedValueOnce({ ...player, hp: 100 });

    const result = await players.findOrCreatePlayer(GROUP, USER);

    expect(result.hp).toBe(100);
    expect(findOneAndUpdate.mock.calls[0]![1]).toEqual({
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
      GROUP,
      USER,
      { hp: { $gte: 5 } },
      { $inc: { hp: -5 } },
    );

    expect(result).toBeNull();
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: USER, groupWhatsappId: GROUP, hp: { $gte: 5 } },
      { $inc: { hp: -5 } },
      { returnDocument: "after" },
    );
  });

  test("update falla si el jugador no existe", async () => {
    const { findOneAndUpdate, players } = fakePlayerStore();
    findOneAndUpdate.mockResolvedValueOnce(null);

    await expect(
      players.update(GROUP, USER, { $set: { hp: 1 } }, "setHp"),
    ).rejects.toThrow("Failed to setHp");
  });
});

describe("PlayerService.rekeyProfile", () => {
  const LID = "999@lid";
  const PN = "573000000001@s.whatsapp.net";

  test("sin datos bajo el LID no hace nada", async () => {
    const { findOne, updateOne, users, players } = fakePlayerStore();
    findOne.mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce(null);

    await players.rekeyProfile(GROUP, LID, PN);

    expect(updateOne).not.toHaveBeenCalled();
  });

  test("si solo existe el LID, lo renombra", async () => {
    const { findOne, updateOne, users, players } = fakePlayerStore();
    findOne
      .mockResolvedValueOnce({ ...player, _id: "lid", whatsappId: LID })
      .mockResolvedValueOnce(null);
    users.findOne.mockResolvedValueOnce(null);

    await players.rekeyProfile(GROUP, LID, PN);

    expect(updateOne).toHaveBeenCalledWith(
      { _id: "lid" },
      { $set: { whatsappId: PN } },
    );
  });

  test("si existen los dos, los une en el teléfono y borra el LID", async () => {
    const { findOne, updateOne, deleteOne, players } = fakePlayerStore();
    findOne
      .mockResolvedValueOnce({
        ...player,
        _id: "lid",
        whatsappId: LID,
        hp: 30,
        hpRegenUntil: new Date("2026-12-31T00:00:00-05:00"),
        inventory: { potions: [{ id: "p1", qty: 2 }], drugs: [] },
        equippedWeaponId: "w1",
        ownedWeaponIds: ["w1"],
      })
      .mockResolvedValueOnce({
        ...player,
        _id: "pn",
        whatsappId: PN,
        hp: 90,
        inventory: { potions: [{ id: "p1", qty: 1 }], drugs: [] },
        ownedWeaponIds: ["w2"],
        ownedLuxuryIds: ["r1"],
      });

    await players.rekeyProfile(GROUP, LID, PN);

    expect(updateOne).toHaveBeenCalledWith(
      { _id: "pn" },
      {
        $set: {
          hp: 90,
          inventory: { potions: [{ id: "p1", qty: 3 }], drugs: [] },
          ownedWeaponIds: ["w2", "w1"],
          ownedLuxuryIds: ["r1"],
          equippedWeaponId: "w1",
        },
        $unset: { hpRegenUntil: "", hpRegenFrom: "", hpRegenStartHp: "" },
      },
    );
    expect(deleteOne).toHaveBeenCalledWith({ _id: "lid" });
  });
});
