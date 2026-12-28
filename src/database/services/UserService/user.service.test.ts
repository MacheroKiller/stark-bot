import { beforeEach, describe, expect, mock, test } from "bun:test";
import { ObjectId } from "mongodb";
import type { User } from "../../interfaces/user.interface";

const findOneAndUpdate = mock();
const bulkWrite = mock();
const countDocuments = mock();
const findOne = mock();
const updateMany = mock();
const updateOne = mock();
const deleteMany = mock();

const toArray = mock();
const next = mock();
const cursor = {
  sort: mock().mockReturnThis(),
  skip: mock().mockReturnThis(),
  limit: mock().mockReturnThis(),
  project: mock().mockReturnThis(),
  toArray,
  next,
};

const find = mock((_filter: Record<string, unknown>) => cursor);

mock.module("../../models/user.model", () => ({
  getUserCollection: () => ({
    findOneAndUpdate,
    bulkWrite,
    countDocuments,
    findOne,
    find,
    updateMany,
    updateOne,
    deleteMany,
  }),
}));

const { UserService } = await import("./user.service");

describe("UserService.findOrCreateAndIncrement", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("llama a Mongo con el filtro correcto", async () => {
    findOneAndUpdate.mockResolvedValue({
      whatsappId: "123",
      totalMessagesSent: 1,
    });

    const service = new UserService();
    await service.findOrCreateAndIncrement("123", "456");

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123", groupWhatsappId: "456" },
      expect.objectContaining({
        $inc: { totalMessagesSent: 1 },
        $setOnInsert: {
          whatsappId: "123",
          groupWhatsappId: "456",
          isAdmin: false,
          hp: 100,
          inventory: {
            hand: [],
            potions: [],
            drugs: [],
            fish: [],
            enchantBooks: [],
            fishingRod: null,
          },
          ownedWeaponIds: [],
          ownedLuxuryIds: [],
          hasAnvil: false,
          rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
          fishingXp: 0,
        },
      }),
      expect.objectContaining({ upsert: true }),
    );
  });
});

describe("UserService.findOrCreatePlayer", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("crea el jugador con hp 100 e inventario de mano vacío", async () => {
    const created = {
      whatsappId: "123",
      groupWhatsappId: "456",
      isAdmin: false,
      totalMessagesSent: 0,
      hp: 100,
      inventory: {
        hand: [],
        potions: [],
        drugs: [],
        fish: [],
        enchantBooks: [],
        fishingRod: null,
      },
      ownedWeaponIds: [],
      ownedLuxuryIds: [],
      hasAnvil: false,
      rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
      fishingXp: 0,
    };
    findOneAndUpdate.mockResolvedValueOnce(created);

    const service = new UserService();
    const result = await service.findOrCreatePlayer("456", "123");

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123", groupWhatsappId: "456" },
      {
        $setOnInsert: {
          whatsappId: "123",
          groupWhatsappId: "456",
          isAdmin: false,
          hp: 100,
          inventory: {
            hand: [],
            potions: [],
            drugs: [],
            fish: [],
            enchantBooks: [],
            fishingRod: null,
          },
          ownedWeaponIds: [],
          ownedLuxuryIds: [],
          hasAnvil: false,
          rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
          fishingXp: 0,
          totalMessagesSent: 0,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    expect(result).toEqual(created);
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  test("backfilla hp e inventory en usuarios legacy", async () => {
    const legacy = {
      whatsappId: "123",
      groupWhatsappId: "456",
      isAdmin: false,
      totalMessagesSent: 10,
    };
    const patched = {
      ...legacy,
      hp: 100,
      inventory: {
        hand: [],
        potions: [],
        drugs: [],
        fish: [],
        enchantBooks: [],
        fishingRod: null,
      },
      ownedWeaponIds: [],
      ownedLuxuryIds: [],
      hasAnvil: false,
      rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
      fishingXp: 0,
    };
    findOneAndUpdate
      .mockResolvedValueOnce(legacy)
      .mockResolvedValueOnce(patched);

    const service = new UserService();
    const result = await service.findOrCreatePlayer("456", "123");

    expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(findOneAndUpdate.mock.calls[1]).toEqual([
      { whatsappId: "123", groupWhatsappId: "456" },
      {
        $set: {
          hp: 100,
          inventory: {
            hand: [],
            potions: [],
            drugs: [],
            fish: [],
            enchantBooks: [],
            fishingRod: null,
          },
          ownedWeaponIds: [],
          ownedLuxuryIds: [],
          hasAnvil: false,
          rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
          fishingXp: 0,
        },
      },
      { returnDocument: "after" },
    ]);
    expect(result).toEqual(patched);
  });
});

describe("UserService.findUserByPosition", () => {
  beforeEach(() => {
    find.mockReset();
    find.mockImplementation(() => cursor);

    cursor.sort.mockClear();
    cursor.skip.mockClear();
    cursor.limit.mockClear();
    next.mockReset();
  });

  test("returns null when position is less than 1", async () => {
    const service = new UserService();

    const result = await service.findUserByPosition("group-1", 0);

    expect(result).toBeNull();
    expect(find).not.toHaveBeenCalled();
  });

  test("returns null when no user exists at the given position", async () => {
    next.mockResolvedValue(null);

    const service = new UserService();

    const result = await service.findUserByPosition("group-1", 3);

    expect(result).toBeNull();

    expect(find).toHaveBeenCalledWith({
      groupWhatsappId: "group-1",
    });

    expect(cursor.sort).toHaveBeenCalledWith({
      totalMessagesSent: -1,
    });

    expect(cursor.skip).toHaveBeenCalledWith(2);

    expect(cursor.limit).toHaveBeenCalledWith(1);
  });

  test("returns the ranked user", async () => {
    const fakeUserId = new ObjectId();

    next.mockResolvedValue({
      _id: fakeUserId,
      whatsappId: "123",
      groupWhatsappId: "group-1",
      totalMessagesSent: 42,
      isAdmin: false,
    });

    const service = new UserService();

    const result = await service.findUserByPosition("group-1", 2);

    expect(find).toHaveBeenCalledWith({
      groupWhatsappId: "group-1",
    });

    expect(cursor.sort).toHaveBeenCalledWith({
      totalMessagesSent: -1,
    });

    expect(cursor.skip).toHaveBeenCalledWith(1);

    expect(cursor.limit).toHaveBeenCalledWith(1);

    expect(result).toMatchObject({
      _id: fakeUserId,
      whatsappId: "123",
      groupWhatsappId: "group-1",
      totalMessagesSent: 42,
      isAdmin: false,
      position: 2,
    });
  });
});

describe("UserService.getTopMessageSenders", () => {
  beforeEach(() => {
    find.mockReset();
    find.mockImplementation(() => cursor);

    cursor.sort.mockClear();
    cursor.skip.mockClear();
    cursor.limit.mockClear();
    cursor.project.mockClear();
    toArray.mockReset();
  });

  test("consulta por groupWhatsappId, ordena descendente y limita a 5", async () => {
    const fakeUsers = [
      {
        _id: new ObjectId(),
        whatsappId: "1",
        groupWhatsappId: "grupo-A",
        isAdmin: false,
        totalMessagesSent: 99,
      },
    ] as User[];
    toArray.mockResolvedValue(fakeUsers);

    const service = new UserService();
    const result = await service.getTopMessageSenders("grupo-A");

    expect(find).toHaveBeenCalledWith({ groupWhatsappId: "grupo-A" });
    expect(cursor.sort).toHaveBeenCalledWith({ totalMessagesSent: -1 });
    expect(cursor.limit).toHaveBeenCalledWith(5);
    expect(result).toEqual(fakeUsers);
  });

  test("devuelve array vacío si no hay usuarios en el grupo", async () => {
    toArray.mockResolvedValue([]);

    const service = new UserService();
    const result = await service.getTopMessageSenders("grupo-vacio");

    expect(result).toEqual([]);
  });
});

describe("UserService.resetGroupPlayers", () => {
  beforeEach(() => {
    updateMany.mockReset();
  });

  test("reinicia vida, inventario, espadas y lujos del grupo", async () => {
    updateMany.mockResolvedValue({ modifiedCount: 2 });

    const service = new UserService();
    await service.resetGroupPlayers("grupo-A");

    expect(updateMany).toHaveBeenCalledWith(
      { groupWhatsappId: "grupo-A" },
      {
        $set: {
          hp: 100,
          inventory: {
            hand: [],
            potions: [],
            drugs: [],
            fish: [],
            enchantBooks: [],
            fishingRod: null,
          },
          ownedWeaponIds: [],
          ownedLuxuryIds: [],
          hasAnvil: false,
          rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
          fishingXp: 0,
        },
        $unset: {
          hpRegenUntil: "",
          hpRegenFrom: "",
          hpRegenStartHp: "",
        },
      },
    );
  });
});

describe("UserService.findUser", () => {
  beforeEach(() => {
    findOne.mockReset();
  });

  test("busca por whatsappId y groupWhatsappId", async () => {
    const fakeUser = {
      _id: new ObjectId(),
      whatsappId: "123",
      groupWhatsappId: "456",
      isAdmin: false,
      totalMessagesSent: 0,
    } as User;
    findOne.mockResolvedValue(fakeUser);

    const service = new UserService();
    const result = await service.findUser("456", "123");

    expect(findOne).toHaveBeenCalledWith({
      whatsappId: "123",
      groupWhatsappId: "456",
    });
    expect(result).toEqual(fakeUser);
  });

  test("devuelve null si el usuario no existe", async () => {
    findOne.mockResolvedValue(null);

    const service = new UserService();
    const result = await service.findUser("456", "no-existe");

    expect(result).toBeNull();
  });
});

describe("UserService.setAdminStatus", () => {
  beforeEach(() => {
    bulkWrite.mockReset();
  });

  test("no llama a Mongo si el array de updates está vacío", async () => {
    const service = new UserService();
    await service.setAdminStatus("grupo-A", []);

    expect(bulkWrite).not.toHaveBeenCalled();
  });

  test("arma un updateOne por cada participante, con upsert", async () => {
    const service = new UserService();
    await service.setAdminStatus("grupo-A", [
      { whatsappId: "111", isAdmin: true },
      { whatsappId: "222", isAdmin: false },
    ]);

    expect(bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: { whatsappId: "111", groupWhatsappId: "grupo-A" },
          update: {
            $setOnInsert: {
              whatsappId: "111",
              groupWhatsappId: "grupo-A",
              hp: 100,
              inventory: {
                hand: [],
                potions: [],
                drugs: [],
                fish: [],
                enchantBooks: [],
                fishingRod: null,
              },
              ownedWeaponIds: [],
              ownedLuxuryIds: [],
              hasAnvil: false,
              rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
              fishingXp: 0,
            },
            $set: { isAdmin: true },
            $unset: { leftAt: "" },
          },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: { whatsappId: "222", groupWhatsappId: "grupo-A" },
          update: {
            $setOnInsert: {
              whatsappId: "222",
              groupWhatsappId: "grupo-A",
              hp: 100,
              inventory: {
                hand: [],
                potions: [],
                drugs: [],
                fish: [],
                enchantBooks: [],
                fishingRod: null,
              },
              ownedWeaponIds: [],
              ownedLuxuryIds: [],
              hasAnvil: false,
              rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
              fishingXp: 0,
            },
            $set: { isAdmin: false },
            $unset: { leftAt: "" },
          },
          upsert: true,
        },
      },
    ]);
  });

  test("no repite isAdmin en $setOnInsert y $set (conflicto en Mongo)", async () => {
    const service = new UserService();
    await service.setAdminStatus("grupo-A", [
      { whatsappId: "111", isAdmin: true },
    ]);

    const [ops] = bulkWrite.mock.calls[0] as [any[]];
    const { $setOnInsert, $set } = ops[0].updateOne.update;
    const overlap = Object.keys($setOnInsert).filter((k) => k in $set);
    expect(overlap).toEqual([]);
  });
});

describe("UserService.findUserList", () => {
  beforeEach(() => {
    find.mockReset();
    find.mockImplementation(() => cursor);
    toArray.mockReset();
  });

  test("finds users by whatsapp ids", async () => {
    const users = [
      {
        _id: new ObjectId(),
        whatsappId: "111",
        groupWhatsappId: "group-1",
        totalMessagesSent: 10,
        isAdmin: false,
      },
      {
        _id: new ObjectId(),
        whatsappId: "222",
        groupWhatsappId: "group-1",
        totalMessagesSent: 5,
        isAdmin: true,
      },
    ] as User[];

    toArray.mockResolvedValue(users);

    const service = new UserService();

    const result = await service.findUserList("group-1", ["111", "222"]);

    expect(find).toHaveBeenCalledWith({
      groupWhatsappId: "group-1",
      whatsappId: {
        $in: ["111", "222"],
      },
    });

    expect(result).toEqual(users);
  });
});

describe("UserService.findUserPositionList", () => {
  beforeEach(() => {
    find.mockReset();
    find.mockImplementation(() => cursor);
    toArray.mockReset();

    cursor.sort.mockClear();
    cursor.project.mockClear();
  });

  test("returns the positions of the requested users", async () => {
    toArray.mockResolvedValue([
      {
        whatsappId: "333",
        totalMessagesSent: 100,
      },
      {
        whatsappId: "111",
        totalMessagesSent: 90,
      },
      {
        whatsappId: "222",
        totalMessagesSent: 80,
      },
    ]);

    const service = new UserService();

    const result = await service.findUserPositionList("group-1", [
      "111",
      "222",
    ]);

    expect(find).toHaveBeenCalledWith({
      groupWhatsappId: "group-1",
    });

    expect(cursor.sort).toHaveBeenCalledWith({
      totalMessagesSent: -1,
    });

    expect(cursor.project).toHaveBeenCalledWith({
      whatsappId: 1,
      totalMessagesSent: 1,
    });

    expect(result.get("111")).toBe(2);
    expect(result.get("222")).toBe(3);
  });
});

describe("UserService.resetTotalMessagesSent", () => {
  beforeEach(() => {
    updateMany.mockReset();
  });

  test("resetea totalMessagesSent a 0 para todos los usuarios del grupo", async () => {
    updateMany.mockResolvedValue({ modifiedCount: 7 });

    const service = new UserService();
    const result = await service.resetTotalMessagesSent("grupo-A");

    expect(updateMany).toHaveBeenCalledWith(
      { groupWhatsappId: "grupo-A" },
      { $set: { totalMessagesSent: 0 } },
    );
    expect(result).toBe(7);
  });

  test("no toca ningún otro campo del documento (ej. isAdmin)", async () => {
    updateMany.mockResolvedValue({ modifiedCount: 3 });

    const service = new UserService();
    await service.resetTotalMessagesSent("grupo-A");

    const call = updateMany.mock.calls[0];
    expect(call).toBeDefined();

    const [, updateArg] = call!;
    expect(updateArg.$set).toEqual({ totalMessagesSent: 0 });
  });

  test("devuelve 0 si no había usuarios en el grupo", async () => {
    updateMany.mockResolvedValue({ modifiedCount: 0 });

    const service = new UserService();
    const result = await service.resetTotalMessagesSent("grupo-vacio");

    expect(result).toBe(0);
  });
  describe("UserService.findInactiveUsers", () => {
    beforeEach(() => {
      find.mockReset();
      find.mockImplementation(() => cursor);
      toArray.mockReset();
    });

    test("filtra por groupWhatsappId, totalMessagesSent menor al umbral, y excluye admins", async () => {
      const inactiveUsers = [
        {
          _id: new ObjectId(),
          whatsappId: "111",
          groupWhatsappId: "grupo-A",
          totalMessagesSent: 2,
          isAdmin: false,
        },
      ] as User[];
      toArray.mockResolvedValue(inactiveUsers);

      const service = new UserService();
      const result = await service.findInactiveUsers("grupo-A", 5);

      expect(find).toHaveBeenCalledWith({
        groupWhatsappId: "grupo-A",
        isAdmin: { $ne: true },
        totalMessagesSent: { $lt: 5 },
        leftAt: { $exists: false },
      });
      expect(result).toEqual(inactiveUsers);
    });

    test("nunca incluye admins, aunque tengan pocos mensajes", async () => {
      toArray.mockResolvedValue([]);

      const service = new UserService();
      await service.findInactiveUsers("grupo-A", 5);

      // regresión: si alguien saca isAdmin: false del filtro,
      // este test detecta que un admin con pocos mensajes podría
      // terminar en la lista de purga
      const [filterArg] = find.mock.calls[0]!;
      expect(filterArg).toHaveProperty("isAdmin", { $ne: true });
    });

    test("devuelve array vacío si nadie está por debajo del umbral", async () => {
      toArray.mockResolvedValue([]);

      const service = new UserService();
      const result = await service.findInactiveUsers("grupo-A", 5);

      expect(result).toEqual([]);
    });

    test("respeta el umbral pasado como parámetro, no un valor fijo", async () => {
      toArray.mockResolvedValue([]);

      const service = new UserService();
      await service.findInactiveUsers("grupo-A", 10);

      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({ totalMessagesSent: { $lt: 10 } }),
      );
    });
  });

  describe("UserService.markUsersLeft / markUsersReturned", () => {
    beforeEach(() => {
      updateMany.mockReset();
      deleteMany.mockReset();
    });

    test("al salir reinicia mensajes y admin, sin borrar ni tocar el inventario", async () => {
      const now = new Date("2026-01-02T12:00:00Z");
      await new UserService().markUsersLeft("grupo-A", ["111", "222"], now);

      expect(updateMany).toHaveBeenCalledWith(
        { groupWhatsappId: "grupo-A", whatsappId: { $in: ["111", "222"] } },
        { $set: { leftAt: now, totalMessagesSent: 0, isAdmin: false } },
      );
      expect(deleteMany).not.toHaveBeenCalled();
    });

    test("al volver quita la marca de salida", async () => {
      await new UserService().markUsersReturned("grupo-A", ["111"]);

      expect(updateMany).toHaveBeenCalledWith(
        { groupWhatsappId: "grupo-A", whatsappId: { $in: ["111"] } },
        { $unset: { leftAt: "" } },
      );
    });

    test("no llama a Mongo si el array de whatsappIds está vacío", async () => {
      const service = new UserService();
      await service.markUsersLeft("grupo-A", []);
      await service.markUsersReturned("grupo-A", []);

      expect(updateMany).not.toHaveBeenCalled();
    });
  });

  describe("UserService.setTotalMessagesSent", () => {
    beforeEach(() => {
      updateOne.mockReset();
    });

    test("setea totalMessagesSent y hace upsert con isAdmin=false en el insert", async () => {
      updateOne.mockResolvedValue({ acknowledged: true });

      const service = new UserService();
      await service.setTotalMessagesSent("grupo-A", "111", 100);

      expect(updateOne).toHaveBeenCalledWith(
        { whatsappId: "111", groupWhatsappId: "grupo-A" },
        {
          $set: { totalMessagesSent: 100 },
          $setOnInsert: {
            whatsappId: "111",
            groupWhatsappId: "grupo-A",
            isAdmin: false,
            hp: 100,
            inventory: {
              hand: [],
              potions: [],
              drugs: [],
              fish: [],
              enchantBooks: [],
              fishingRod: null,
            },
            ownedWeaponIds: [],
            ownedLuxuryIds: [],
            hasAnvil: false,
            rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
            fishingXp: 0,
          },
        },
        { upsert: true },
      );
    });
  });
});

const playerFields = {
  hp: 100,
  inventory: {
    hand: [],
    potions: [],
    drugs: [],
    fish: [],
    enchantBooks: [],
    fishingRod: null,
  },
  ownedWeaponIds: [] as string[],
  ownedLuxuryIds: [] as string[],
  hasAnvil: false,
  rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
  fishingXp: 0,
};

describe("UserService HP regen", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("damageHp al llegar a 0 inicia regeneración hasta el siguiente día", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
        hp: 1,
      })
      .mockResolvedValueOnce({
        whatsappId: "u",
        groupWhatsappId: "g",
        ...playerFields,
        hp: 0,
      });

    const service = new UserService();
    const result = await service.damageHp(
      "g",
      "u",
      1,
      new Date("2026-12-10T15:00:00-05:00"),
    );

    expect(result.hp).toBe(0);
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: {
        hp: 0,
        hpRegenFrom: new Date("2026-12-10T15:00:00-05:00"),
        hpRegenUntil: new Date("2026-12-11T00:00:00-05:00"),
        hpRegenStartHp: 0,
      },
    });
  });

  test("findOrCreatePlayer restaura la vida al pasar el siguiente día", async () => {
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

    const service = new UserService();
    const result = await service.findOrCreatePlayer("g", "u");

    expect(result.hp).toBe(100);
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { hp: 100 },
      $unset: { hpRegenUntil: "", hpRegenFrom: "", hpRegenStartHp: "" },
    });
  });
});

describe("UserService luxuries", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("addLuxury no duplica un id", async () => {
    findOneAndUpdate.mockResolvedValueOnce({
      ...playerFields,
      ownedLuxuryIds: ["r1"],
    });

    const service = new UserService();
    const result = await service.addLuxury("g", "u", "r1");

    expect(result).toBeNull();
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  test("addLuxury hace $addToSet si no lo tiene", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({ ...playerFields })
      .mockResolvedValueOnce({ ...playerFields, ownedLuxuryIds: ["r1"] });

    const service = new UserService();
    const result = await service.addLuxury("g", "u", "r1");

    expect(result?.ownedLuxuryIds).toEqual(["r1"]);
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $addToSet: { ownedLuxuryIds: "r1" },
    });
  });

  test("removeLuxury hace $pull", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({ ...playerFields, ownedLuxuryIds: ["r1"] })
      .mockResolvedValueOnce({ ...playerFields });

    const service = new UserService();
    await service.removeLuxury("g", "u", "r1");

    expect(findOneAndUpdate.mock.calls[1]![0]).toEqual({
      whatsappId: "u",
      groupWhatsappId: "g",
      ownedLuxuryIds: "r1",
    });
    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $pull: { ownedLuxuryIds: "r1" },
    });
  });
});

describe("UserService enchant books", () => {
  const books = [{ id: "book-lure-1", qty: 2 }];

  beforeEach(() => {
    findOneAndUpdate.mockReset();
    findOneAndUpdate.mockResolvedValueOnce({
      hp: 100,
      inventory: {
        hand: [],
        potions: [],
        drugs: [],
        fish: [],
        enchantBooks: books,
        fishingRod: null,
      },
      ownedWeaponIds: [],
      ownedLuxuryIds: [],
      hasAnvil: true,
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
      fishingXp: 100,
    });
  });

  test("aplicar gasta libro y XP y fija el nivel en una sola escritura", async () => {
    await new UserService().applyEnchantBook("grupo-A", "111", {
      id: "book-lure-1",
      kind: "lure",
      level: 1,
      xpCost: 20,
    });

    const [filter, update] = findOneAndUpdate.mock.calls[1]!;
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
    await new UserService().combineEnchantBooks("grupo-A", "111", {
      fromId: "book-lure-1",
      qty: 2,
      toId: "book-lure-2",
      xpCost: 20,
    });

    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { "inventory.enchantBooks": [{ id: "book-lure-2", qty: 1 }] },
      $inc: { fishingXp: -20 },
    });
  });

  test("sin libros suficientes no escribe nada", async () => {
    const result = await new UserService().combineEnchantBooks(
      "grupo-A",
      "111",
      {
        fromId: "book-lure-2",
        qty: 2,
        toId: "book-lure-3",
        xpCost: 45,
      },
    );

    expect(result).toBeNull();
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("UserService.setFishingRodWithEnchants", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("equipa la caña y guarda luck/lure en la misma escritura", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        hp: 100,
        inventory: {
          hand: [],
          potions: [],
          drugs: [],
          fish: [],
          enchantBooks: [],
          fishingRod: null,
        },
        ownedWeaponIds: [],
        ownedLuxuryIds: [],
        hasAnvil: false,
        rodEnchantments: { luckOfTheSea: 0, lure: 0 },
        fishingXp: 0,
      })
      .mockResolvedValueOnce({
        inventory: {
          fishingRod: { id: "rod-netherite", name: "Caña de netherite" },
        },
        rodEnchantments: { luckOfTheSea: 3, lure: 2 },
      });

    await new UserService().setFishingRodWithEnchants(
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
});
