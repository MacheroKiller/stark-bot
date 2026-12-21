import { Service } from "../../../framework/container";
import type { ClientSession } from "mongodb";
import type { Wallet } from "../../interfaces/wallet.interface";
import { getWalletCollection } from "../../models/wallet.model";

function assertPositiveAmount(amount: number, label = "amount"): void {
  if (
    !Number.isFinite(amount) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new Error(`Invalid ${label}: ${amount}`);
  }
}

/** Midnight America/Bogota for the calendar day of `now` (Bogota has no DST). */
export function startOfDayInBogota(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);

  if (!year || !month || !day) {
    throw new Error("Failed to resolve America/Bogota calendar day");
  }

  return new Date(
    `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00-05:00`,
  );
}

/**
 * Manages per-user wallets inside a WhatsApp group.
 *
 * Balance never goes below 0: debits are atomic and only apply when
 * `balance >= amount`.
 */
@Service()
export class WalletService {
  /**
   * Returns the wallet for a user in a group, creating one with balance 0
   * if it does not exist yet.
   */
  async findOrCreate(
    groupWhatsappId: string,
    whatsappId: string,
    session?: ClientSession,
  ): Promise<Wallet> {
    const now = new Date();
    const wallet = await getWalletCollection().findOneAndUpdate(
      { groupWhatsappId, whatsappId },
      {
        $setOnInsert: {
          groupWhatsappId,
          whatsappId,
          balance: 0,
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

    if (!wallet) {
      throw new Error(
        `Failed to findOrCreate wallet for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return wallet;
  }

  async findWallet(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<Wallet | null> {
    return getWalletCollection().findOne({ groupWhatsappId, whatsappId });
  }

  /**
   * Sets absolute balance (upsert). Used by `/casino enable` seeding.
   * Allows 0; rejects negatives / non-integers.
   */
  async setBalance(
    groupWhatsappId: string,
    whatsappId: string,
    balance: number,
  ): Promise<Wallet> {
    if (
      !Number.isFinite(balance) ||
      !Number.isSafeInteger(balance) ||
      balance < 0
    ) {
      throw new Error(`Invalid balance: ${balance}`);
    }

    const now = new Date();
    const wallet = await getWalletCollection().findOneAndUpdate(
      { groupWhatsappId, whatsappId },
      {
        $set: { balance, updatedAt: now },
        $setOnInsert: {
          groupWhatsappId,
          whatsappId,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!wallet) {
      throw new Error(
        `Failed to setBalance for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return wallet;
  }

  /** Sets every wallet in a group to `balance` and clears payday claims. */
  async resetGroupWallets(
    groupWhatsappId: string,
    balance: number,
  ): Promise<void> {
    if (
      !Number.isFinite(balance) ||
      !Number.isSafeInteger(balance) ||
      balance < 0
    ) {
      throw new Error(`Invalid balance: ${balance}`);
    }

    await getWalletCollection().updateMany(
      { groupWhatsappId },
      {
        $set: { balance, updatedAt: new Date() },
        $unset: { lastPaydayAt: "" },
      },
    );
  }

  /** Bulk absolute balance set for many users in one group. */
  async setBalancesForUsers(
    groupWhatsappId: string,
    whatsappIds: readonly string[],
    balance: number,
  ): Promise<void> {
    if (
      !Number.isFinite(balance) ||
      !Number.isSafeInteger(balance) ||
      balance < 0
    ) {
      throw new Error(`Invalid balance: ${balance}`);
    }

    const unique = [...new Set(whatsappIds.filter(Boolean))];
    if (unique.length === 0) return;

    const now = new Date();
    await getWalletCollection().bulkWrite(
      unique.map((whatsappId) => ({
        updateOne: {
          filter: { groupWhatsappId, whatsappId },
          update: {
            $set: { balance, updatedAt: now },
            $unset: { lastPaydayAt: "" },
            $setOnInsert: {
              groupWhatsappId,
              whatsappId,
              createdAt: now,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }

  /**
   * One-time join bonus: creates the wallet with `amount` if it does not exist.
   * If a wallet already exists, leaves it unchanged and returns `granted: false`.
   */
  async tryGrantJoinBonus(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
  ): Promise<{ granted: boolean; wallet: Wallet }> {
    assertPositiveAmount(amount);

    const now = new Date();
    const before = await getWalletCollection().findOneAndUpdate(
      { groupWhatsappId, whatsappId },
      {
        $setOnInsert: {
          groupWhatsappId,
          whatsappId,
          balance: amount,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true, returnDocument: "before" },
    );

    if (before) {
      return { granted: false, wallet: before };
    }

    const wallet = await this.findWallet(groupWhatsappId, whatsappId);
    if (!wallet) {
      throw new Error(
        `Join bonus wallet missing after insert: ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return { granted: true, wallet };
  }

  /**
   * Highest balances in a group (descending). Ties keep Mongo order.
   */
  async findTopByBalance(
    groupWhatsappId: string,
    limit = 3,
  ): Promise<Wallet[]> {
    if (!Number.isSafeInteger(limit) || limit <= 0) {
      throw new Error(`Invalid limit: ${limit}`);
    }

    return getWalletCollection()
      .find({ groupWhatsappId })
      .sort({ balance: -1 })
      .limit(limit)
      .toArray();
  }

  /**
   * Daily payday claim. Succeeds at most once per calendar day (America/Bogota).
   * @returns Updated wallet, or `null` if already claimed today.
   */
  async claimPayday(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    now: Date = new Date(),
  ): Promise<Wallet | null> {
    assertPositiveAmount(amount);

    await this.findOrCreate(groupWhatsappId, whatsappId);

    const dayStart = startOfDayInBogota(now);

    return getWalletCollection().findOneAndUpdate(
      {
        groupWhatsappId,
        whatsappId,
        $or: [
          { lastPaydayAt: { $exists: false } },
          { lastPaydayAt: null },
          { lastPaydayAt: { $lt: dayStart } },
        ],
      },
      {
        $inc: { balance: amount },
        $set: { lastPaydayAt: now, updatedAt: now },
      },
      { returnDocument: "after" },
    );
  }

  /**
   * Adds funds. Rejects non-positive amounts.
   * @returns Updated wallet.
   */
  async credit(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    session?: ClientSession,
  ): Promise<Wallet> {
    assertPositiveAmount(amount);

    await this.findOrCreate(groupWhatsappId, whatsappId, session);

    const wallet = await getWalletCollection().findOneAndUpdate(
      { groupWhatsappId, whatsappId },
      {
        $inc: { balance: amount },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after", ...(session ? { session } : {}) },
    );

    if (!wallet) {
      throw new Error(
        `Wallet not found for credit: ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return wallet;
  }

  /**
   * Moves the whole balance out of a wallet.
   * @returns Amount taken (0 if the wallet was empty).
   */
  async takeAllBalance(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<number> {
    await this.findOrCreate(groupWhatsappId, whatsappId);

    const before = await getWalletCollection().findOneAndUpdate(
      {
        groupWhatsappId,
        whatsappId,
        balance: { $gt: 0 },
      },
      {
        $set: { balance: 0, updatedAt: new Date() },
      },
      { returnDocument: "before" },
    );

    if (!before || before.balance <= 0) return 0;
    return before.balance;
  }

  /**
   * Removes funds only if the wallet has enough balance.
   * @returns Updated wallet, or `null` if balance would go below 0.
   */
  async debit(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    session?: ClientSession,
  ): Promise<Wallet | null> {
    assertPositiveAmount(amount);

    await this.findOrCreate(groupWhatsappId, whatsappId, session);

    return getWalletCollection().findOneAndUpdate(
      {
        groupWhatsappId,
        whatsappId,
        balance: { $gte: amount },
      },
      {
        $inc: { balance: -amount },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after", ...(session ? { session } : {}) },
    );
  }
}
