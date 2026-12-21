import { beforeEach, describe, expect, mock, test } from "bun:test";
import { ObjectId } from "mongodb";
import type { Group } from "../../interfaces/group.interface";
import { GroupService } from "./group.service";

const findOne = mock();
const findOneAndUpdate = mock();
const toArray = mock();
const find = mock(() => ({ toArray }));

mock.module("../../models/group.model", () => ({
  getGroupCollection: () => ({ findOne, findOneAndUpdate, find }),
}));

describe("GroupService.findByWhatsappId", () => {
  beforeEach(() => {
    findOne.mockReset();
  });

  test("busca por whatsappId", async () => {
    const fakeGroup = {
      _id: new ObjectId(),
      whatsappId: "123-456@g.us",
      name: "Grupo de prueba",
      status: "approved" as const,
    };
    findOne.mockResolvedValue(fakeGroup);

    const service = new GroupService();
    const result = await service.findByWhatsappId("123-456@g.us");

    expect(findOne).toHaveBeenCalledWith({ whatsappId: "123-456@g.us" });
    expect(result).toEqual(fakeGroup);
  });

  test("devuelve null si el grupo no existe", async () => {
    findOne.mockResolvedValue(null);

    const service = new GroupService();
    const result = await service.findByWhatsappId("no-existe@g.us");

    expect(result).toBeNull();
  });
});

describe("GroupService.findOrCreate", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("usa whatsappId como filtro y hace upsert con returnDocument after", async () => {
    const group: Group = {
      whatsappId: "123-456@g.us",
      name: "Grupo de prueba",
      status: "pending",
    };
    findOneAndUpdate.mockResolvedValue(group);

    const service = new GroupService();
    await service.findOrCreate(group);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      { $setOnInsert: group },
      { upsert: true, returnDocument: "after" },
    );
  });

  test("$setOnInsert coloca los campos en la raíz del documento, no anidados", async () => {
    const group: Group = {
      whatsappId: "123-456@g.us",
      name: "Grupo de prueba",
      status: "pending",
    };
    findOneAndUpdate.mockResolvedValue(group);

    const service = new GroupService();
    await service.findOrCreate(group);

    const [, updateArg] = findOneAndUpdate.mock.calls[0]!;

    expect(updateArg.$setOnInsert).not.toHaveProperty("group");
    expect(updateArg.$setOnInsert).toEqual(
      expect.objectContaining({
        whatsappId: "123-456@g.us",
        name: "Grupo de prueba",
        status: "pending",
      }),
    );
  });
});

describe("GroupService.updateStatus", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("actualiza status, resolvedBy, y setea resolvedAt", async () => {
    const updatedGroup = {
      _id: new ObjectId(),
      whatsappId: "123-456@g.us",
      name: "Grupo de prueba",
      status: "approved" as const,
      resolvedBy: "573001111111@s.whatsapp.net",
    };
    findOneAndUpdate.mockResolvedValue(updatedGroup);

    const service = new GroupService();
    const result = await service.updateStatus(
      "123-456@g.us",
      "approved",
      "573001111111@s.whatsapp.net",
    );

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      {
        $set: {
          status: "approved",
          resolvedAt: expect.any(Date),
          resolvedBy: "573001111111@s.whatsapp.net",
        },
      },
      { returnDocument: "after" },
    );
    expect(result).toEqual(updatedGroup);
  });

  test("funciona igual para status 'rejected'", async () => {
    const updatedGroup = {
      _id: new ObjectId(),
      whatsappId: "123-456@g.us",
      name: "Grupo de prueba",
      status: "rejected" as const,
    };
    findOneAndUpdate.mockResolvedValue(updatedGroup);

    const service = new GroupService();
    await service.updateStatus(
      "123-456@g.us",
      "rejected",
      "573001111111@s.whatsapp.net",
    );

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      expect.objectContaining({
        $set: expect.objectContaining({ status: "rejected" }),
      }),
      expect.anything(),
    );
  });

  test("no toca whatsappId ni name del documento existente", async () => {
    findOneAndUpdate.mockResolvedValue({});

    const service = new GroupService();
    await service.updateStatus(
      "123-456@g.us",
      "approved",
      "573001111111@s.whatsapp.net",
    );

    const [, updateArg] = findOneAndUpdate.mock.calls[0]!;

    expect(updateArg.$set).not.toHaveProperty("whatsappId");
    expect(updateArg.$set).not.toHaveProperty("name");
  });
  describe("GroupService.setLastResetAt", () => {
    beforeEach(() => {
      findOneAndUpdate.mockReset();
    });

    test("setea lastResetAt con la fecha dada", async () => {
      const fixedDate = new Date("2026-01-01T00:00:00Z");
      findOneAndUpdate.mockResolvedValue({});

      const service = new GroupService();
      await service.setLastResetAt("123-456@g.us", fixedDate);

      expect(findOneAndUpdate).toHaveBeenCalledWith(
        { whatsappId: "123-456@g.us" },
        { $set: { lastResetAt: fixedDate } },
        { returnDocument: "after" },
      );
    });

    test("usa new Date() por defecto si no se pasa fecha", async () => {
      findOneAndUpdate.mockResolvedValue({});

      const service = new GroupService();
      await service.setLastResetAt("123-456@g.us");

      const [, updateArg] = findOneAndUpdate.mock.calls[0]!;
      expect(updateArg.$set.lastResetAt).toBeInstanceOf(Date);
    });
  });
});

describe("GroupService.findApprovedWithCasino", () => {
  beforeEach(() => {
    find.mockClear();
    toArray.mockReset();
  });

  test("solo busca grupos aprobados con el casino activo y el bot prendido", async () => {
    toArray.mockResolvedValue([]);

    const service = new GroupService();
    await service.findApprovedWithCasino();

    expect(find).toHaveBeenCalledWith({
      status: "approved",
      casinoEnabled: true,
      botEnabled: { $ne: false },
    });
  });
});

describe("GroupService bot switch", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("setBotEnabled guarda el estado", async () => {
    findOneAndUpdate.mockResolvedValue(null);

    await new GroupService().setBotEnabled("123-456@g.us", false);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      { $set: { botEnabled: false } },
      { returnDocument: "after" },
    );
  });

  test("isBotEnabled: prendido salvo botEnabled === false", () => {
    const service = new GroupService();
    expect(service.isBotEnabled(null)).toBe(true);
    expect(
      service.isBotEnabled({ whatsappId: "g", name: "G", status: "approved" }),
    ).toBe(true);
    expect(
      service.isBotEnabled({
        whatsappId: "g",
        name: "G",
        status: "approved",
        botEnabled: false,
      }),
    ).toBe(false);
  });
});

describe("GroupService.setCasinoEnabled", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("sets casinoEnabled to true", async () => {
    findOneAndUpdate.mockResolvedValue({
      whatsappId: "123-456@g.us",
      casinoEnabled: true,
    });

    const service = new GroupService();
    await service.setCasinoEnabled("123-456@g.us", true);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      { $set: { casinoEnabled: true } },
      { returnDocument: "after" },
    );
  });

  test("sets casinoEnabled to false", async () => {
    findOneAndUpdate.mockResolvedValue({
      whatsappId: "123-456@g.us",
      casinoEnabled: false,
    });

    const service = new GroupService();
    await service.setCasinoEnabled("123-456@g.us", false);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      { $set: { casinoEnabled: false } },
      { returnDocument: "after" },
    );
  });
});

describe("GroupService mute / mimic", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("addMuted uses $addToSet", async () => {
    findOneAndUpdate.mockResolvedValue({
      whatsappId: "123-456@g.us",
      mutedJids: ["u@lid"],
    });

    const service = new GroupService();
    await service.addMuted("123-456@g.us", "u@lid");

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      { $addToSet: { mutedJids: "u@lid" } },
      { returnDocument: "after" },
    );
  });

  test("removeMimicked uses $pull", async () => {
    findOneAndUpdate.mockResolvedValue({
      whatsappId: "123-456@g.us",
      mimickedJids: [],
    });

    const service = new GroupService();
    await service.removeMimicked("123-456@g.us", "u@lid");

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { whatsappId: "123-456@g.us" },
      { $pull: { mimickedJids: "u@lid" } },
      { returnDocument: "after" },
    );
  });

  test("isMuted / isMimicked helpers", () => {
    const service = new GroupService();
    const group = {
      whatsappId: "g",
      name: "n",
      status: "approved" as const,
      mutedJids: ["a@lid"],
      mimickedJids: ["b@lid"],
    };
    expect(service.isMuted(group, "a@lid")).toBe(true);
    expect(service.isMuted(group, "b@lid")).toBe(false);
    expect(service.isMimicked(group, "b@lid")).toBe(true);
    expect(service.isMimicked(null, "b@lid")).toBe(false);
  });
});

describe("GroupService.isCasinoEnabled", () => {
  const service = new GroupService();

  test("true only when casinoEnabled === true", () => {
    expect(
      service.isCasinoEnabled({
        whatsappId: "g",
        name: "n",
        status: "approved",
        casinoEnabled: true,
      }),
    ).toBe(true);
  });

  test("false by default when missing or false", () => {
    expect(
      service.isCasinoEnabled({
        whatsappId: "g",
        name: "n",
        status: "approved",
      }),
    ).toBe(false);
    expect(
      service.isCasinoEnabled({
        whatsappId: "g",
        name: "n",
        status: "approved",
        casinoEnabled: false,
      }),
    ).toBe(false);
    expect(service.isCasinoEnabled(null)).toBe(false);
  });
});
