import { Service } from "../../../framework/container";
import type { ClientSession } from "mongodb";
import { RACE_CONFIG } from "../../../core/casino/race/race.config";
import type {
  RaceStore,
  RaceTransaction,
} from "../../../core/casino/race/race.store";
import type { Race } from "../../../core/casino/race/race.types";
import { getGroupCollection } from "../../models/group.model";
import {
  getRaceCollection,
  getRaceReceiptCollection,
} from "../../models/race.model";
import { getMongoClient } from "../../mongo";
import { WalletService } from "../WalletService/wallet.service";
import { CasinoBankService } from "../CasinoBankService/casino-bank.service";

class MongoRaceTransaction implements RaceTransaction {
  constructor(
    private readonly session: ClientSession,
    private readonly wallets: WalletService,
    private readonly house: CasinoBankService,
  ) {}

  async eligible(group: string, lock = true): Promise<boolean> {
    const filter = {
      whatsappId: group,
      status: "approved" as const,
      casinoEnabled: true,
      botEnabled: { $ne: false },
      isAnnouncementOnly: { $ne: true },
    };
    if (!lock)
      return Boolean(
        await getGroupCollection().findOne(filter, { session: this.session }),
      );
    const updated = await getGroupCollection().updateOne(
      filter,
      { $inc: { raceRevision: 1 } },
      { session: this.session },
    );
    return updated.matchedCount === 1;
  }
  active(group: string) {
    return getRaceCollection().findOne(
      { groupWhatsappId: group, active: true },
      { session: this.session },
    );
  }
  latest(group: string) {
    return getRaceCollection().findOne(
      { groupWhatsappId: group, active: false },
      { sort: { completedAt: -1 }, session: this.session },
    );
  }
  get(id: string) {
    return getRaceCollection().findOne({ _id: id }, { session: this.session });
  }
  async insert(race: Race) {
    await getRaceCollection().insertOne(race, { session: this.session });
  }
  async save(race: Race) {
    const result = await getRaceCollection().replaceOne(
      { _id: race._id },
      race,
      { session: this.session },
    );
    if (result.matchedCount !== 1)
      throw new Error("Race disappeared during transaction");
  }
  async remember(group: string, message: string, expiresAt: Date) {
    const result = await getRaceReceiptCollection().updateOne(
      { _id: `${group}:${message}` },
      { $setOnInsert: { groupWhatsappId: group, expiresAt } },
      { upsert: true, session: this.session },
    );
    return result.upsertedCount === 1;
  }
  async debit(group: string, user: string, amount: number) {
    return Boolean(await this.wallets.debit(group, user, amount, this.session));
  }
  async credit(group: string, user: string, amount: number) {
    await this.wallets.credit(group, user, amount, this.session);
  }
  async bank(amount: number) {
    if (amount > 0)
      await this.house.creditFromGame("race", amount, this.session);
    if (amount < 0)
      await this.house.debitForGame("race", -amount, this.session);
  }
}

@Service(WalletService, CasinoBankService)
export class MongoRaceStore implements RaceStore {
  constructor(
    private readonly wallets: WalletService = new WalletService(),
    private readonly house: CasinoBankService = new CasinoBankService(),
  ) {}

  async transaction<T>(work: (tx: RaceTransaction) => Promise<T>): Promise<T> {
    // Concurrent starts and receipt upserts can race on a unique index. Retry
    // the whole transaction, so it observes the now-existing document.
    for (let attempt = 0; ; attempt++) {
      try {
        return await getMongoClient().withSession((session) =>
          session.withTransaction(
            () =>
              work(new MongoRaceTransaction(session, this.wallets, this.house)),
            {
              readPreference: "primary",
              readConcern: { level: "snapshot" },
              writeConcern: { w: "majority" },
            },
          ),
        );
      } catch (error) {
        if (attempt >= 3 || (error as { code?: number }).code !== 11000)
          throw error;
      }
    }
  }
  active(group: string) {
    return getRaceCollection().findOne({
      groupWhatsappId: group,
      active: true,
    });
  }
  latest(group: string) {
    return getRaceCollection().findOne(
      { groupWhatsappId: group, active: false },
      { sort: { completedAt: -1 } },
    );
  }
  history(group: string, user?: string) {
    if (!user)
      return getRaceCollection()
        .find({ groupWhatsappId: group, state: "COMPLETED" })
        .project<Race>({ "result.snapshots": 0 })
        .sort({ completedAt: -1 })
        .limit(RACE_CONFIG.historyLimit)
        .toArray();
    return getRaceCollection()
      .aggregate<Race>([
        {
          $match: {
            groupWhatsappId: group,
            state: "COMPLETED",
            "bets.userJid": user,
          },
        },
        { $sort: { completedAt: -1 } },
        {
          $set: {
            bets: {
              $filter: {
                input: "$bets",
                as: "bet",
                cond: { $eq: ["$$bet.userJid", user] },
              },
            },
          },
        },
        { $unset: "result.snapshots" },
      ])
      .toArray();
  }
  due(now: Date) {
    return getRaceCollection()
      .find({
        $or: [
          { active: true },
          {
            "notification.sent": false,
            "notification.nextAt": { $lte: now },
            "notification.attempts": {
              $lt: RACE_CONFIG.notificationMaxAttempts,
            },
          },
        ],
      })
      .toArray();
  }
  claimNotification(id: string, now: Date, token: string) {
    return getRaceCollection().findOneAndUpdate(
      {
        _id: id,
        "notification.sent": false,
        "notification.nextAt": { $lte: now },
        "notification.attempts": { $lt: RACE_CONFIG.notificationMaxAttempts },
      },
      {
        $set: {
          "notification.token": token,
          "notification.nextAt": new Date(
            now.getTime() + RACE_CONFIG.notificationLeaseMs,
          ),
        },
        $inc: { "notification.attempts": 1 },
      },
      { returnDocument: "after" },
    );
  }
  async finishNotification(
    id: string,
    token: string,
    sent: boolean,
    now: Date,
  ) {
    await getRaceCollection().updateOne(
      { _id: id, "notification.token": token },
      {
        $set: {
          "notification.sent": sent,
          "notification.nextAt": new Date(
            now.getTime() + RACE_CONFIG.notificationRetryMs,
          ),
        },
        $unset: { "notification.token": "" },
      },
    );
  }
}
