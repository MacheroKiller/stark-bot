import { describe, expect, mock, test } from "bun:test";
import { GroupCleanupService } from "./group-cleanup.service";

const GROUP = "120363000000000001@g.us";

function fakeCollection(deletedCount: number) {
  return {
    deleteMany: mock(async (_filter: object) => ({ deletedCount })),
    deleteOne: mock(async (_filter: object) => ({ deletedCount: 1 })),
  };
}

describe("GroupCleanupService.purgeGroup", () => {
  test("borra el grupo y todo lo que cuelga de él", async () => {
    const groups = fakeCollection(0);
    const users = fakeCollection(12);
    const playerProfiles = fakeCollection(6);
    const fishingProfiles = fakeCollection(4);
    const wallets = fakeCollection(10);
    const messageLogs = fakeCollection(300);
    const summaryReports = fakeCollection(2);
    const remove = mock(async () => {});

    const service = new GroupCleanupService(
      { remove },
      {
        groups: () => groups,
        users: () => users,
        playerProfiles: () => playerProfiles,
        fishingProfiles: () => fishingProfiles,
        wallets: () => wallets,
        messageLogs: () => messageLogs,
        summaryReports: () => summaryReports,
      },
    );

    const result = await service.purgeGroup(GROUP);

    expect(result).toEqual({
      group: 1,
      users: 12,
      playerProfiles: 6,
      fishingProfiles: 4,
      wallets: 10,
      messageLogs: 300,
      summaryReports: 2,
    });
    for (const collection of [
      users,
      playerProfiles,
      fishingProfiles,
      wallets,
      messageLogs,
      summaryReports,
    ]) {
      expect(collection.deleteMany).toHaveBeenCalledWith({
        groupWhatsappId: GROUP,
      });
    }
    expect(groups.deleteOne).toHaveBeenCalledWith({ whatsappId: GROUP });
    expect(remove).toHaveBeenCalledWith(GROUP);
  });

  test("si falla un borrado, el grupo no se borra", async () => {
    const groups = fakeCollection(0);
    const failing = {
      deleteMany: mock(async () => {
        throw new Error("db down");
      }),
      deleteOne: mock(async () => ({ deletedCount: 0 })),
    };
    const service = new GroupCleanupService(
      { remove: async () => {} },
      {
        groups: () => groups,
        users: () => failing,
        playerProfiles: () => fakeCollection(0),
        fishingProfiles: () => fakeCollection(0),
        wallets: () => fakeCollection(0),
        messageLogs: () => fakeCollection(0),
        summaryReports: () => fakeCollection(0),
      },
    );

    await expect(service.purgeGroup(GROUP)).rejects.toThrow("db down");
    expect(groups.deleteOne).not.toHaveBeenCalled();
  });
});
