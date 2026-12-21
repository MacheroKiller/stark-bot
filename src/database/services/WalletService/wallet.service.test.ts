import { beforeEach, describe, expect, mock, test } from "bun:test";

const findOneAndUpdate = mock();
const findOne = mock();
const bulkWrite = mock();
const updateMany = mock();

mock.module("../../models/wallet.model", () => ({
  getWalletCollection: () => ({
    findOneAndUpdate,
    findOne,
    bulkWrite,
    updateMany,
  }),
}));

const { WalletService } = await import("./wallet.service");

const GROUP = "120363432697830377@g.us";
const USER = "573116728523@s.whatsapp.net";

describe("WalletService.findOrCreate", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("upserts with balance 0", async () => {
    findOneAndUpdate.mockResolvedValue({
      groupWhatsappId: GROUP,
      whatsappId: USER,
      balance: 0,
    });

    const service = new WalletService();
    const wallet = await service.findOrCreate(GROUP, USER);

    expect(wallet.balance).toBe(0);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { groupWhatsappId: GROUP, whatsappId: USER },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({
          balance: 0,
          groupWhatsappId: GROUP,
          whatsappId: USER,
        }),
      }),
      expect.objectContaining({ upsert: true, returnDocument: "after" }),
    );
  });
});

describe("WalletService.credit", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("rejects non-positive amounts", async () => {
    const service = new WalletService();
    await expect(service.credit(GROUP, USER, 0)).rejects.toThrow(/Invalid/);
    await expect(service.credit(GROUP, USER, -5)).rejects.toThrow(/Invalid/);
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("increments balance after ensuring wallet exists", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 0,
      })
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 100,
      });

    const service = new WalletService();
    const wallet = await service.credit(GROUP, USER, 100);

    expect(wallet.balance).toBe(100);
    expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(findOneAndUpdate.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ $inc: { balance: 100 } }),
    );
  });
});

describe("WalletService.setBalance / setBalancesForUsers", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
    bulkWrite.mockReset();
  });

  test("setBalance upserts absolute balance", async () => {
    findOneAndUpdate.mockResolvedValue({
      groupWhatsappId: GROUP,
      whatsappId: USER,
      balance: 1000,
    });

    const service = new WalletService();
    const wallet = await service.setBalance(GROUP, USER, 1000);

    expect(wallet.balance).toBe(1000);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { groupWhatsappId: GROUP, whatsappId: USER },
      expect.objectContaining({
        $set: expect.objectContaining({ balance: 1000 }),
        $setOnInsert: expect.objectContaining({
          groupWhatsappId: GROUP,
          whatsappId: USER,
        }),
      }),
      expect.objectContaining({ upsert: true, returnDocument: "after" }),
    );
  });

  test("setBalancesForUsers bulkWrite upserts each user", async () => {
    bulkWrite.mockResolvedValue({ ok: 1 });

    const service = new WalletService();
    await service.setBalancesForUsers(GROUP, [USER, "222@lid", USER], 1000);

    expect(bulkWrite).toHaveBeenCalledTimes(1);
    const ops = bulkWrite.mock.calls[0]?.[0] as unknown[];
    expect(ops).toHaveLength(2);
  });
});

describe("WalletService.resetGroupWallets", () => {
  beforeEach(() => {
    updateMany.mockReset();
  });

  test("deja el saldo del grupo en el valor inicial y limpia el payday", async () => {
    updateMany.mockResolvedValue({ modifiedCount: 3 });

    const service = new WalletService();
    await service.resetGroupWallets(GROUP, 1000);

    expect(updateMany).toHaveBeenCalledWith(
      { groupWhatsappId: GROUP },
      {
        $set: expect.objectContaining({ balance: 1000 }),
        $unset: { lastPaydayAt: "" },
      },
    );
  });
});

describe("WalletService.takeAllBalance", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("deja el saldo en 0 y devuelve lo que había", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 750,
      })
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 750,
      });

    const service = new WalletService();
    const taken = await service.takeAllBalance(GROUP, USER);

    expect(taken).toBe(750);
    expect(findOneAndUpdate.mock.calls[1]?.[0]).toEqual({
      groupWhatsappId: GROUP,
      whatsappId: USER,
      balance: { $gt: 0 },
    });
    expect(findOneAndUpdate.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        $set: expect.objectContaining({ balance: 0 }),
      }),
    );
  });

  test("devuelve 0 si no había saldo", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 0,
      })
      .mockResolvedValueOnce(null);

    const service = new WalletService();
    expect(await service.takeAllBalance(GROUP, USER)).toBe(0);
  });
});

describe("WalletService.debit", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("rejects non-positive amounts", async () => {
    const service = new WalletService();
    await expect(service.debit(GROUP, USER, 0)).rejects.toThrow(/Invalid/);
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  test("uses balance >= amount filter so balance cannot go negative", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 50,
      })
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 20,
      });

    const service = new WalletService();
    const wallet = await service.debit(GROUP, USER, 30);

    expect(wallet?.balance).toBe(20);
    expect(findOneAndUpdate.mock.calls[1]?.[0]).toEqual({
      groupWhatsappId: GROUP,
      whatsappId: USER,
      balance: { $gte: 30 },
    });
    expect(findOneAndUpdate.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ $inc: { balance: -30 } }),
    );
  });

  test("returns null when funds are insufficient", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce({
        groupWhatsappId: GROUP,
        whatsappId: USER,
        balance: 10,
      })
      .mockResolvedValueOnce(null);

    const service = new WalletService();
    const wallet = await service.debit(GROUP, USER, 50);

    expect(wallet).toBeNull();
  });
});
