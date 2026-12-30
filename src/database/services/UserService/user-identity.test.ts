import { beforeEach, describe, expect, mock, test } from "bun:test";

const userFindOne = mock();
const userUpdateOne = mock();
const userDeleteOne = mock();
const userDistinct = mock();
const walletDistinct = mock();
const walletFindOne = mock();
const walletUpdateOne = mock();
const walletDeleteOne = mock();
const groupFindOne = mock();
const groupUpdateOne = mock();
const playerDistinct = mock();
const fishingDistinct = mock();
const profileRekey = mock(async (_g: string, _from: string, _to: string) => {});
const profileRekeys = [profileRekey];

mock.module("../../models/user.model", () => ({
  getUserCollection: () => ({
    findOne: userFindOne,
    updateOne: userUpdateOne,
    deleteOne: userDeleteOne,
    distinct: userDistinct,
  }),
}));

mock.module("../../models/wallet.model", () => ({
  getWalletCollection: () => ({
    findOne: walletFindOne,
    updateOne: walletUpdateOne,
    deleteOne: walletDeleteOne,
    distinct: walletDistinct,
  }),
}));

// Nobody else mocks the profile models; the services take injected fakes.
mock.module("../../models/player-profile.model", () => ({
  getPlayerProfileCollection: () => ({ distinct: playerDistinct }),
}));

mock.module("../../models/fishing-profile.model", () => ({
  getFishingProfileCollection: () => ({ distinct: fishingDistinct }),
}));

mock.module("../../models/group.model", () => ({
  getGroupCollection: () => ({
    findOne: groupFindOne,
    updateOne: groupUpdateOne,
  }),
}));

const { mergeGroupIdentities, rekeyWallet, rekeyWhatsappIdentity } =
  await import("./user-identity");

const GROUP = "120363000000000001@g.us";
const LID = "111111111111111@lid";
const PN = "573000000001@s.whatsapp.net";

describe("rekeyWhatsappIdentity", () => {
  beforeEach(() => {
    userFindOne.mockReset();
    userUpdateOne.mockReset();
    userDeleteOne.mockReset();
    walletFindOne.mockReset();
    walletUpdateOne.mockReset();
    walletDeleteOne.mockReset();
    groupFindOne.mockReset();
    groupUpdateOne.mockReset();
    profileRekey.mockClear();
    playerDistinct.mockReset().mockResolvedValue([]);
    fishingDistinct.mockReset().mockResolvedValue([]);
    groupFindOne.mockResolvedValue(null);
    walletFindOne.mockResolvedValue(null);
  });

  test("overlapping merges add the old wallet only once", async () => {
    const claimed = new Date("2026-01-02T12:00:00Z");
    const wallets = new Map<string, any>([
      [LID, { _id: LID, balance: 400, lastPaydayAt: claimed }],
      [PN, { _id: PN, balance: 100 }],
    ]);
    userFindOne.mockResolvedValue(null);
    walletFindOne.mockImplementation(async (f: any) => {
      await Bun.sleep(1);
      return wallets.get(f.whatsappId) ?? null;
    });
    walletUpdateOne.mockImplementation(async (f: any, u: any) => {
      const wallet = wallets.get(f._id);
      wallet.balance += u.$inc.balance;
      wallet.lastPaydayAt = u.$max.lastPaydayAt;
    });
    walletDeleteOne.mockImplementation(async (f: any) => {
      wallets.delete(f._id);
    });

    await Promise.all([
      rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, profileRekeys),
      rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, profileRekeys),
    ]);

    expect(wallets.has(LID)).toBe(false);
    expect(wallets.get(PN)).toEqual({
      _id: PN,
      balance: 500,
      lastPaydayAt: claimed,
    });
  });

  test("mergeGroupIdentities only touches members with LID data", async () => {
    userDistinct.mockResolvedValue([]);
    walletDistinct.mockResolvedValue([LID]);
    userFindOne.mockResolvedValue(null);
    walletFindOne.mockResolvedValueOnce({ _id: "w", balance: 50 });

    await mergeGroupIdentities(
      GROUP,
      [
        { lid: LID, phone: PN },
        { lid: "999999999999999@lid", phone: "573000000009@s.whatsapp.net" },
      ],
      rekeyWallet,
      profileRekeys,
    );

    expect(userFindOne).toHaveBeenCalledTimes(1);
    expect(walletUpdateOne).toHaveBeenCalledWith(
      { _id: "w" },
      { $set: { whatsappId: PN } },
    );
  });

  test("wallets move through the given function, not directly", async () => {
    userDistinct.mockResolvedValue([]);
    walletDistinct.mockResolvedValue([LID]);
    userFindOne.mockResolvedValue(null);
    walletFindOne.mockResolvedValue({ _id: "w", balance: 50 });
    const raceAware = mock(async () => {});

    await rekeyWhatsappIdentity(GROUP, LID, PN, raceAware, profileRekeys);
    await mergeGroupIdentities(
      GROUP,
      [{ lid: LID, phone: PN }],
      raceAware,
      profileRekeys,
    );

    expect(raceAware.mock.calls as unknown[]).toEqual([
      [GROUP, LID, PN],
      [GROUP, LID, PN],
    ]);
    expect(walletUpdateOne).not.toHaveBeenCalled();
  });

  test("renames user doc when only the LID exists", async () => {
    userFindOne
      .mockResolvedValueOnce({
        _id: "from",
        whatsappId: LID,
      })
      .mockResolvedValueOnce(null);

    await rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, profileRekeys);

    expect(userUpdateOne).toHaveBeenCalledWith(
      { _id: "from" },
      { $set: { whatsappId: PN } },
    );
    expect(userDeleteOne).not.toHaveBeenCalled();
  });

  test("moves the profiles first, then merges only membership", async () => {
    const order: string[] = [];
    profileRekey.mockImplementationOnce(async () => {
      order.push("profiles");
    });
    userFindOne
      .mockImplementationOnce(async () => {
        order.push("users");
        return {
          _id: "from",
          whatsappId: LID,
          totalMessagesSent: 5,
          isAdmin: true,
        };
      })
      .mockResolvedValueOnce({
        _id: "to",
        whatsappId: PN,
        totalMessagesSent: 2,
        isAdmin: false,
      });

    await rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, profileRekeys);

    expect(profileRekey).toHaveBeenCalledWith(GROUP, LID, PN);
    expect(order).toEqual(["profiles", "users"]);
    expect(userUpdateOne).toHaveBeenCalledWith(
      { _id: "to" },
      { $set: { totalMessagesSent: 5, isAdmin: true } },
    );
    expect(userDeleteOne).toHaveBeenCalledWith({ _id: "from" });
  });

  test("mergeGroupIdentities also rekeys LIDs that only have a profile", async () => {
    userDistinct.mockResolvedValue([]);
    walletDistinct.mockResolvedValue([]);
    playerDistinct.mockResolvedValue([LID]);
    userFindOne.mockResolvedValue(null);
    walletFindOne.mockResolvedValue(null);

    await mergeGroupIdentities(
      GROUP,
      [{ lid: LID, phone: PN }],
      rekeyWallet,
      profileRekeys,
    );

    expect(profileRekey).toHaveBeenCalledWith(GROUP, LID, PN);
  });
});
