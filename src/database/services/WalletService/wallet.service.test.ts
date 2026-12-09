import { beforeEach, describe, expect, mock, test } from "bun:test";

const findOneAndUpdate = mock();
const findOne = mock();

mock.module("../../models/wallet.model", () => ({
  getWalletCollection: () => ({
    findOneAndUpdate,
    findOne,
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
