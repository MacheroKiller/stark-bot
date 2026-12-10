import { beforeEach, describe, expect, mock, test } from "bun:test";

const findOneAndUpdate = mock();

mock.module("../../models/casino-bank.model", () => ({
  getCasinoBankCollection: () => ({
    findOneAndUpdate,
  }),
}));

const { CasinoBankService, CASINO_BANK_ID } = await import(
  "./casino-bank.service"
);

const emptyBank = {
  _id: CASINO_BANK_ID,
  balance: 0,
  games: {
    sicBo: { net: 0 },
    roulette: { net: 0 },
    coinflip: { net: 0 },
    blackjack: { net: 0 },
  },
};

describe("CasinoBankService.getOrCreate", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("upserts singleton with balance 0", async () => {
    findOneAndUpdate.mockResolvedValue(emptyBank);

    const service = new CasinoBankService();
    const bank = await service.getOrCreate();

    expect(bank.balance).toBe(0);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: CASINO_BANK_ID },
      expect.objectContaining({
        $setOnInsert: expect.objectContaining({
          balance: 0,
          games: {
            sicBo: { net: 0 },
            roulette: { net: 0 },
            coinflip: { net: 0 },
            blackjack: { net: 0 },
          },
        }),
      }),
      expect.objectContaining({ upsert: true, returnDocument: "after" }),
    );
  });

  test("backfills roulette ledger on older bank docs", async () => {
    const legacyBank = {
      _id: CASINO_BANK_ID,
      balance: 10,
      games: { sicBo: { net: 10 }, coinflip: { net: 0 }, blackjack: { net: 0 } },
    };
    const migrated = {
      ...legacyBank,
      games: {
        sicBo: { net: 10 },
        roulette: { net: 0 },
        coinflip: { net: 0 },
        blackjack: { net: 0 },
      },
    };

    findOneAndUpdate
      .mockResolvedValueOnce(legacyBank)
      .mockResolvedValueOnce(migrated);

    const service = new CasinoBankService();
    const bank = await service.getOrCreate();

    expect(bank.games.roulette.net).toBe(0);
    expect(findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: CASINO_BANK_ID, "games.roulette": { $exists: false } },
      expect.objectContaining({
        $set: expect.objectContaining({
          "games.roulette": { net: 0 },
        }),
      }),
      expect.objectContaining({ returnDocument: "after" }),
    );
  });
});

describe("CasinoBankService.resetWithCapital", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("sets balance and zeroes all game nets", async () => {
    findOneAndUpdate.mockResolvedValue({
      ...emptyBank,
      balance: 100_000_000,
    });

    const service = new CasinoBankService();
    const bank = await service.resetWithCapital(100_000_000);

    expect(bank.balance).toBe(100_000_000);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: CASINO_BANK_ID },
      expect.objectContaining({
        $set: expect.objectContaining({
          balance: 100_000_000,
          games: {
            sicBo: { net: 0 },
            roulette: { net: 0 },
            coinflip: { net: 0 },
            blackjack: { net: 0 },
          },
        }),
      }),
      expect.objectContaining({ upsert: true, returnDocument: "after" }),
    );
  });
});

describe("CasinoBankService.creditFromGame / debitForGame", () => {
  beforeEach(() => {
    findOneAndUpdate.mockReset();
  });

  test("credit increments balance and sicBo net", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce(emptyBank)
      .mockResolvedValueOnce({
        ...emptyBank,
        balance: 50,
        games: {
          sicBo: { net: 50 },
          roulette: { net: 0 },
          coinflip: { net: 0 },
          blackjack: { net: 0 },
        },
      });

    const service = new CasinoBankService();
    const bank = await service.creditFromGame("sicBo", 50);

    expect(bank.balance).toBe(50);
    expect(findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: CASINO_BANK_ID },
      expect.objectContaining({
        $inc: { balance: 50, "games.sicBo.net": 50 },
      }),
      expect.objectContaining({ returnDocument: "after" }),
    );
  });

  test("credit increments balance and roulette net", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce(emptyBank)
      .mockResolvedValueOnce({
        ...emptyBank,
        balance: 25,
        games: {
          sicBo: { net: 0 },
          roulette: { net: 25 },
          coinflip: { net: 0 },
          blackjack: { net: 0 },
        },
      });

    const service = new CasinoBankService();
    const bank = await service.creditFromGame("roulette", 25);

    expect(bank.balance).toBe(25);
    expect(findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: CASINO_BANK_ID },
      expect.objectContaining({
        $inc: { balance: 25, "games.roulette.net": 25 },
      }),
      expect.objectContaining({ returnDocument: "after" }),
    );
  });

  test("credit increments balance and coinflip net", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce(emptyBank)
      .mockResolvedValueOnce({
        ...emptyBank,
        balance: 15,
        games: {
          sicBo: { net: 0 },
          roulette: { net: 0 },
          coinflip: { net: 15 },
          blackjack: { net: 0 },
        },
      });

    const service = new CasinoBankService();
    const bank = await service.creditFromGame("coinflip", 15);

    expect(bank.balance).toBe(15);
    expect(findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: CASINO_BANK_ID },
      expect.objectContaining({
        $inc: { balance: 15, "games.coinflip.net": 15 },
      }),
      expect.objectContaining({ returnDocument: "after" }),
    );
  });

  test("debit allows negative balance", async () => {
    findOneAndUpdate
      .mockResolvedValueOnce(emptyBank)
      .mockResolvedValueOnce({
        ...emptyBank,
        balance: -100,
        games: {
          sicBo: { net: -100 },
          roulette: { net: 0 },
          coinflip: { net: 0 },
          blackjack: { net: 0 },
        },
      });

    const service = new CasinoBankService();
    const bank = await service.debitForGame("sicBo", 100);

    expect(bank.balance).toBe(-100);
    expect(findOneAndUpdate).toHaveBeenLastCalledWith(
      { _id: CASINO_BANK_ID },
      expect.objectContaining({
        $inc: { balance: -100, "games.sicBo.net": -100 },
      }),
      expect.objectContaining({ returnDocument: "after" }),
    );
  });
});
