import { Service } from "../../../framework/container";
import { ObjectId } from "mongodb";
import { RACE_WRITE } from "../../interfaces/race-effect.interface";
import type {
  RaceEffectKey,
  WalletEffectResult,
} from "../../../core/casino/race/race.types";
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
  ): Promise<Wallet> {
    assertPositiveAmount(amount);

    await this.findOrCreate(groupWhatsappId, whatsappId);

    const wallet = await getWalletCollection().findOneAndUpdate(
      { groupWhatsappId, whatsappId },
      {
        $inc: { balance: amount },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" },
    );

    if (!wallet) {
      throw new Error(
        `Wallet not found for credit: ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return wallet;
  }

  /** Atomically apply a signed delta and record its decision, including insufficient funds. */
  async applyRaceEffect(
    walletId: string,
    key: RaceEffectKey,
    amount: number,
  ): Promise<WalletEffectResult> {
    if (!Number.isSafeInteger(amount))
      throw new Error("Invalid race wallet effect");
    const wallets = getWalletCollection();
    const id = new ObjectId(walletId);
    const path = `raceEffects.${key.scope}`;
    const accepted = amount >= 0 ? true : { $gte: ["$balance", -amount] };
    const updated = await wallets.findOneAndUpdate(
      {
        _id: id,
        $or: [
          { [`${path}.sequence`]: { $exists: false } },
          { [`${path}.sequence`]: { $lt: key.sequence } },
        ],
      },
      [
        {
          $set: {
            balance: {
              $cond: [accepted, { $add: ["$balance", amount] }, "$balance"],
            },
            [path]: { sequence: key.sequence, accepted },
            updatedAt: "$$NOW",
          },
        },
      ],
      { returnDocument: "after", ...RACE_WRITE },
    );
    const wallet = updated ?? (await wallets.findOne({ _id: id }));
    if (!wallet) return "missing";
    const marker = wallet.raceEffects?.[key.scope];
    if (!marker || marker.sequence < key.sequence)
      throw new Error("Race wallet effect marker missing");
    if (marker.sequence > key.sequence) return "superseded";
    return marker.accepted ? "applied" : "insufficient";
  }

  /** Rename a wallet, or move its balance through a durable transfer marker when both identities have wallets. */
  async moveRaceWallet(
    group: string,
    sourceWalletId: string,
    from: string,
    to: string,
    key: RaceEffectKey,
  ): Promise<void> {
    const wallets = getWalletCollection();
    const id = new ObjectId(sourceWalletId);
    for (;;) {
      const source = await wallets.findOne({
        _id: id,
        groupWhatsappId: group,
        whatsappId: from,
      });
      if (!source) return;
      const previous = source.raceTransfer;
      if (previous?.scope === key.scope && previous.sequence > key.sequence)
        return;
      if (previous?.scope === key.scope && previous.sequence === key.sequence) {
        if (!previous.complete) {
          const result = await this.applyRaceEffect(
            previous.targetWalletId,
            key,
            previous.amount,
          );
          if (result === "missing" || result === "insufficient")
            throw new Error("Race wallet transfer target unavailable");
          await wallets.updateOne(
            {
              _id: id,
              "raceTransfer.scope": key.scope,
              "raceTransfer.sequence": key.sequence,
            },
            { $set: { "raceTransfer.complete": true } },
            RACE_WRITE,
          );
        }
        // An unrelated player reward may have reached the alias since the transfer.
        // Leave any remaining balance for a later rekey rather than discard it.
        await wallets.deleteOne(
          {
            _id: id,
            whatsappId: from,
            balance: 0,
            "raceTransfer.scope": key.scope,
            "raceTransfer.sequence": key.sequence,
            "raceTransfer.complete": true,
            $or: [
              { [`raceEffects.${key.scope}.sequence`]: { $exists: false } },
              { [`raceEffects.${key.scope}.sequence`]: { $lte: key.sequence } },
            ],
          },
          RACE_WRITE,
        );
        return;
      }
      if (previous && !previous.complete)
        throw new Error("Earlier wallet transfer is unfinished");
      const target = await wallets.findOne({
        groupWhatsappId: group,
        whatsappId: to,
      });
      const filter = {
        _id: id,
        whatsappId: from,
        $or: [
          { raceTransfer: { $exists: false } },
          {
            "raceTransfer.complete": true,
            $or: [
              { "raceTransfer.scope": { $ne: key.scope } },
              { "raceTransfer.sequence": { $lt: key.sequence } },
            ],
          },
        ],
      };
      if (!target) {
        try {
          const renamed = await wallets.updateOne(
            filter,
            { $set: { whatsappId: to } },
            RACE_WRITE,
          );
          if (renamed.matchedCount === 1) return;
        } catch (error) {
          if ((error as { code?: number }).code !== 11000) throw error;
        }
        continue;
      }
      // Capture the balance and zero it in the same document write. The marker
      // contains all information needed to resume the credit after a crash.
      await wallets.updateOne(
        filter,
        [
          {
            $set: {
              raceTransfer: {
                scope: key.scope,
                sequence: key.sequence,
                targetWalletId: target._id!.toHexString(),
                amount: "$balance",
                complete: false,
              },
              balance: 0,
              updatedAt: "$$NOW",
            },
          },
        ],
        RACE_WRITE,
      );
    }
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
  ): Promise<Wallet | null> {
    assertPositiveAmount(amount);

    await this.findOrCreate(groupWhatsappId, whatsappId);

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
      { returnDocument: "after" },
    );
  }
}
