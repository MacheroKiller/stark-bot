import { beforeEach, describe, expect, mock, test } from "bun:test";

const userFindOne = mock();
const userUpdateOne = mock();
const userDeleteOne = mock();
const walletFindOne = mock();
const walletUpdateOne = mock();
const walletDeleteOne = mock();
const groupFindOne = mock();
const groupUpdateOne = mock();

mock.module("../../models/user.model", () => ({
  getUserCollection: () => ({
    findOne: userFindOne,
    updateOne: userUpdateOne,
    deleteOne: userDeleteOne,
  }),
}));

mock.module("../../models/wallet.model", () => ({
  getWalletCollection: () => ({
    findOne: walletFindOne,
    updateOne: walletUpdateOne,
    deleteOne: walletDeleteOne,
  }),
}));

mock.module("../../models/group.model", () => ({
  getGroupCollection: () => ({
    findOne: groupFindOne,
    updateOne: groupUpdateOne,
  }),
}));

const { rekeyWhatsappIdentity } = await import("./user-identity");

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
    groupFindOne.mockResolvedValue(null);
    walletFindOne.mockResolvedValue(null);
  });

  test("renames user doc when only the LID exists", async () => {
    userFindOne
      .mockResolvedValueOnce({
        _id: "from",
        whatsappId: LID,
        inventory: { fishingRod: { id: "rod-wood", name: "Wood" }, fish: [] },
      })
      .mockResolvedValueOnce(null);

    await rekeyWhatsappIdentity(GROUP, LID, PN);

    expect(userUpdateOne).toHaveBeenCalledWith(
      { _id: "from" },
      { $set: { whatsappId: PN } },
    );
    expect(userDeleteOne).not.toHaveBeenCalled();
  });

  test("merges fishing inventory when both docs exist", async () => {
    userFindOne
      .mockResolvedValueOnce({
        _id: "from",
        whatsappId: LID,
        inventory: {
          hand: [],
          potions: [],
          drugs: [],
          fish: [{ id: "cod", qty: 2 }],
          enchantBooks: [],
          fishingRod: { id: "rod-wood", name: "Wood" },
        },
        fishingXp: 10,
        hasAnvil: false,
        rodEnchantments: { luckOfTheSea: 1, lure: 0 },
        ownedWeaponIds: [],
        ownedLuxuryIds: [],
        hp: 100,
        totalMessagesSent: 5,
        isAdmin: false,
      })
      .mockResolvedValueOnce({
        _id: "to",
        whatsappId: PN,
        inventory: {
          hand: [],
          potions: [],
          drugs: [],
          fish: [{ id: "salmon", qty: 1 }],
          enchantBooks: [],
          fishingRod: null,
        },
        fishingXp: 3,
        hasAnvil: true,
        rodEnchantments: { luckOfTheSea: 0, lure: 2 },
        ownedWeaponIds: [],
        ownedLuxuryIds: [],
        hp: 80,
        totalMessagesSent: 2,
        isAdmin: false,
      });

    await rekeyWhatsappIdentity(GROUP, LID, PN);

    expect(userDeleteOne).toHaveBeenCalledWith({ _id: "from" });
    const setArg = userUpdateOne.mock.calls[0]?.[1]?.$set;
    expect(setArg.inventory.fishingRod).toEqual({
      id: "rod-wood",
      name: "Wood",
    });
    expect(setArg.inventory.fish).toEqual(
      expect.arrayContaining([
        { id: "salmon", qty: 1 },
        { id: "cod", qty: 2 },
      ]),
    );
    expect(setArg.fishingXp).toBe(10);
    expect(setArg.hasAnvil).toBe(true);
    expect(setArg.rodEnchantments).toEqual({ luckOfTheSea: 1, lure: 2 });
  });
});
