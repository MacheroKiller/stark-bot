import { Service } from "../../../framework/container";
import { RACE_CONFIG } from "../../../core/casino/race/race.config";
import type { RaceStore } from "../../../core/casino/race/race.store";
import type { Race, RaceEffectKey } from "../../../core/casino/race/race.types";
import { RACE_WRITE } from "../../interfaces/race-effect.interface";
import { getGroupCollection } from "../../models/group.model";
import {
  getRaceCollection,
  getRaceReceiptCollection,
} from "../../models/race.model";
import { WalletService } from "../WalletService/wallet.service";
import { CasinoBankService } from "../CasinoBankService/casino-bank.service";

const eligibility = {
  status: "approved" as const,
  casinoEnabled: true,
  botEnabled: { $ne: false },
  isAnnouncementOnly: { $ne: true },
};

@Service(WalletService, CasinoBankService)
export class MongoRaceStore implements RaceStore {
  constructor(
    private readonly wallets: WalletService,
    private readonly house: CasinoBankService,
  ) {}

  async eligible(group: string): Promise<boolean> {
    return Boolean(
      await getGroupCollection().findOne({ whatsappId: group, ...eligibility }),
    );
  }

  get(id: string) {
    return getRaceCollection().findOne({ _id: id });
  }

  async insert(race: Race): Promise<boolean> {
    try {
      await getRaceCollection().insertOne(race, RACE_WRITE);
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  }

  async save(previous: Race, next: Race): Promise<Race | null> {
    const replacement = { ...next, revision: (previous.revision ?? 0) + 1 };
    const result = await getRaceCollection().replaceOne(
      { _id: previous._id, revision: previous.revision ?? { $exists: false } },
      replacement,
      RACE_WRITE,
    );
    return result.matchedCount === 1 ? replacement : null;
  }

  async remember(
    group: string,
    message: string,
    expiresAt: Date,
  ): Promise<boolean> {
    try {
      const result = await getRaceReceiptCollection().updateOne(
        { _id: `${group}:${message}` },
        { $setOnInsert: { groupWhatsappId: group, expiresAt } },
        { upsert: true, ...RACE_WRITE },
      );
      return result.upsertedCount === 1;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  }

  async nextEffect(
    race: Race,
    requireEligible = false,
  ): Promise<RaceEffectKey | null> {
    const group = await getGroupCollection().findOneAndUpdate(
      {
        whatsappId: race.groupWhatsappId,
        ...(requireEligible ? eligibility : {}),
      },
      { $inc: { raceRevision: 1 } },
      { returnDocument: "after", ...RACE_WRITE },
    );
    if (group)
      return { scope: group._id!.toHexString(), sequence: group.raceRevision! };
    // A removed group can still have an outstanding refund: scope it to this race.
    return requireEligible
      ? null
      : { scope: race._id, sequence: (race.revision ?? 0) + 1 };
  }

  async walletId(
    group: string,
    user: string,
    create = true,
  ): Promise<string | null> {
    const wallet = create
      ? await this.wallets.findOrCreate(group, user)
      : await this.wallets.findWallet(group, user);
    return wallet?._id?.toHexString() ?? null;
  }

  applyWallet(walletId: string, key: RaceEffectKey, amount: number) {
    return this.wallets.applyRaceEffect(walletId, key, amount);
  }
  applyBank(key: RaceEffectKey, amount: number) {
    return this.house.applyRaceEffect(key, amount);
  }
  moveWallet(
    group: string,
    sourceWalletId: string,
    from: string,
    to: string,
    key: RaceEffectKey,
  ) {
    return this.wallets.moveRaceWallet(group, sourceWalletId, from, to, key);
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
      { returnDocument: "after", ...RACE_WRITE },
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
      RACE_WRITE,
    );
  }
}
