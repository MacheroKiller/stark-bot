import { Service } from "../../../framework/container";
import type { ClientSession } from "mongodb";
import type {
  CasinoBank,
  CasinoGameId,
} from "../../interfaces/casino-bank.interface";
import { getCasinoBankCollection } from "../../models/casino-bank.model";

export const CASINO_BANK_ID = "global" as const;

const EMPTY_GAME_LEDGERS = {
  sicBo: { net: 0 },
  roulette: { net: 0 },
  coinflip: { net: 0 },
  blackjack: { net: 0 },
} as const;

function assertPositiveAmount(amount: number, label = "amount"): void {
  if (
    !Number.isFinite(amount) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new Error(`Invalid ${label}: ${amount}`);
  }
}

/**
 * Singleton house bank shared by all casino games.
 * Credits/debits update both `balance` and the per-game `net`.
 * Balance is allowed to go negative.
 */
@Service()
export class CasinoBankService {
  async getOrCreate(session?: ClientSession): Promise<CasinoBank> {
    const now = new Date();
    let bank = await getCasinoBankCollection().findOneAndUpdate(
      { _id: CASINO_BANK_ID },
      {
        $setOnInsert: {
          _id: CASINO_BANK_ID,
          balance: 0,
          games: { ...EMPTY_GAME_LEDGERS },
          createdAt: now,
        },
        $set: { updatedAt: now },
      },
      {
        upsert: true,
        returnDocument: "after",
        ...(session ? { session } : {}),
      },
    );

    if (!bank) {
      throw new Error("Failed to getOrCreate casino bank");
    }

    // Older bank docs may predate newer game ledgers — backfill without resetting nets.
    if (!bank.games.roulette) {
      bank =
        (await getCasinoBankCollection().findOneAndUpdate(
          { _id: CASINO_BANK_ID, "games.roulette": { $exists: false } },
          {
            $set: {
              "games.roulette": { net: 0 },
              updatedAt: new Date(),
            },
          },
          { returnDocument: "after", ...(session ? { session } : {}) },
        )) ?? bank;
    }

    if (!bank.games.coinflip) {
      bank =
        (await getCasinoBankCollection().findOneAndUpdate(
          { _id: CASINO_BANK_ID, "games.coinflip": { $exists: false } },
          {
            $set: {
              "games.coinflip": { net: 0 },
              updatedAt: new Date(),
            },
          },
          { returnDocument: "after", ...(session ? { session } : {}) },
        )) ?? bank;
    }

    if (!bank.games.blackjack) {
      bank =
        (await getCasinoBankCollection().findOneAndUpdate(
          { _id: CASINO_BANK_ID, "games.blackjack": { $exists: false } },
          {
            $set: {
              "games.blackjack": { net: 0 },
              updatedAt: new Date(),
            },
          },
          { returnDocument: "after", ...(session ? { session } : {}) },
        )) ?? bank;
    }

    return bank;
  }

  /** House capital top-up. Increases balance only (does not change game nets). */
  async deposit(amount: number): Promise<CasinoBank> {
    assertPositiveAmount(amount);
    await this.getOrCreate();

    const bank = await getCasinoBankCollection().findOneAndUpdate(
      { _id: CASINO_BANK_ID },
      {
        $inc: { balance: amount },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" },
    );

    if (!bank) {
      throw new Error("Casino bank missing on deposit");
    }

    return bank;
  }

  /**
   * Full house reset: set balance to `amount` and zero all game nets.
   * Used by `/casino enable` (set, not increment).
   */
  async resetWithCapital(amount: number): Promise<CasinoBank> {
    assertPositiveAmount(amount);
    const now = new Date();

    const bank = await getCasinoBankCollection().findOneAndUpdate(
      { _id: CASINO_BANK_ID },
      {
        $set: {
          balance: amount,
          games: { ...EMPTY_GAME_LEDGERS },
          updatedAt: now,
        },
        $setOnInsert: {
          _id: CASINO_BANK_ID,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!bank) {
      throw new Error("Casino bank missing on resetWithCapital");
    }

    return bank;
  }

  /** Player stake (or other intake) attributed to a game. */
  async creditFromGame(
    gameId: CasinoGameId,
    amount: number,
    session?: ClientSession,
  ): Promise<CasinoBank> {
    assertPositiveAmount(amount);
    await this.getOrCreate(session);

    const bank = await getCasinoBankCollection().findOneAndUpdate(
      { _id: CASINO_BANK_ID },
      {
        $inc: {
          balance: amount,
          [`games.${gameId}.net`]: amount,
        },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after", ...(session ? { session } : {}) },
    );

    if (!bank) {
      throw new Error(`Casino bank missing on creditFromGame(${gameId})`);
    }

    return bank;
  }

  /**
   * Payout from the house for a game.
   * Allows negative balance / game net (no $gte guard).
   */
  async debitForGame(
    gameId: CasinoGameId,
    amount: number,
    session?: ClientSession,
  ): Promise<CasinoBank> {
    assertPositiveAmount(amount);
    await this.getOrCreate(session);

    const bank = await getCasinoBankCollection().findOneAndUpdate(
      { _id: CASINO_BANK_ID },
      {
        $inc: {
          balance: -amount,
          [`games.${gameId}.net`]: -amount,
        },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after", ...(session ? { session } : {}) },
    );

    if (!bank) {
      throw new Error(`Casino bank missing on debitForGame(${gameId})`);
    }

    return bank;
  }
}
