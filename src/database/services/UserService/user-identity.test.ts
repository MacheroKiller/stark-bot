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
const fishingRekey = mock(async (_g: string, _from: string, _to: string) => {});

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
    fishingRekey.mockClear();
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
      rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, fishingRekey),
      rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, fishingRekey),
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
      fishingRekey,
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

    await rekeyWhatsappIdentity(GROUP, LID, PN, raceAware, fishingRekey);
    await mergeGroupIdentities(
      GROUP,
      [{ lid: LID, phone: PN }],
      raceAware,
      fishingRekey,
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
        inventory: { potions: [], drugs: [] },
      })
      .mockResolvedValueOnce(null);

    await rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, fishingRekey);

    expect(userUpdateOne).toHaveBeenCalledWith(
      { _id: "from" },
      { $set: { whatsappId: PN } },
    );
    expect(userDeleteOne).not.toHaveBeenCalled();
  });

  test("moves fishing first, then merges the consumables", async () => {
    const order: string[] = [];
    fishingRekey.mockImplementationOnce(async () => {
      order.push("fishing");
    });
    userFindOne
      .mockImplementationOnce(async () => {
        order.push("users");
        return {
          _id: "from",
          whatsappId: LID,
          inventory: { potions: [{ id: "p1", qty: 2 }], drugs: [] },
          ownedWeaponIds: [],
          ownedLuxuryIds: [],
          hp: 100,
          totalMessagesSent: 5,
          isAdmin: false,
        };
      })
      .mockResolvedValueOnce({
        _id: "to",
        whatsappId: PN,
        inventory: { potions: [{ id: "p1", qty: 1 }], drugs: [] },
        ownedWeaponIds: [],
        ownedLuxuryIds: [],
        hp: 80,
        totalMessagesSent: 2,
        isAdmin: false,
      });

    await rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, fishingRekey);

    expect(fishingRekey).toHaveBeenCalledWith(GROUP, LID, PN);
    expect(order).toEqual(["fishing", "users"]);
    expect(userDeleteOne).toHaveBeenCalledWith({ _id: "from" });
    const setArg = userUpdateOne.mock.calls[0]?.[1]?.$set;
    expect(setArg["inventory.potions"]).toEqual([{ id: "p1", qty: 3 }]);
    expect(setArg).not.toHaveProperty("inventory");
    expect(setArg).not.toHaveProperty("fishingXp");
  });

  test("keeps the equipped weapon of either doc", async () => {
    const bags = { potions: [], drugs: [] };
    userFindOne
      .mockResolvedValueOnce({
        _id: "from",
        whatsappId: LID,
        inventory: bags,
        equippedWeaponId: "w1",
      })
      .mockResolvedValueOnce({
        _id: "to",
        whatsappId: PN,
        inventory: bags,
        equippedWeaponId: null,
      });

    await rekeyWhatsappIdentity(GROUP, LID, PN, rekeyWallet, fishingRekey);

    const setArg = userUpdateOne.mock.calls[0]?.[1]?.$set;
    expect(setArg.equippedWeaponId).toBe("w1");
  });
});
