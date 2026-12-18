import type {
  CommandOverride,
  Group,
  GroupStatus,
} from "../../interfaces/group.interface";
import { getGroupCollection } from "../../models/group.model";
import { startOfDayInBogota } from "../WalletService/wallet.service";

/**
 * Service responsible for managing WhatsApp groups stored in the database.
 *
 * Responsibilities:
 * - Retrieve groups by their WhatsApp identifier.
 * - Create groups when they do not already exist.
 */
export class GroupService {
  /**
   * Finds a group by its WhatsApp identifier.
   *
   * @param whatsappId - WhatsApp group identifier.
   * @returns The matching group or null if no group is found.
   */
  findByWhatsappId(whatsappId: string) {
    return getGroupCollection().findOne({ whatsappId });
  }

  async setMessageRankLeaderIfMissing(
    whatsappId: string,
    leaderJid: string,
  ): Promise<void> {
    await getGroupCollection().updateOne(
      {
        whatsappId,
        $or: [
          { messageRankLeaderJid: { $exists: false } },
          { messageRankLeaderJid: null },
          { messageRankLeaderJid: "" },
        ],
      },
      { $set: { messageRankLeaderJid: leaderJid } },
    );
  }

  async replaceMessageRankLeader(
    whatsappId: string,
    previousJid: string,
    nextJid: string,
  ): Promise<boolean> {
    const updated = await getGroupCollection().findOneAndUpdate(
      { whatsappId, messageRankLeaderJid: previousJid },
      { $set: { messageRankLeaderJid: nextJid } },
      { returnDocument: "after" },
    );
    return updated != null;
  }

  /** Every registered group in registration order (the `/groups` numbering). */
  async findAll(): Promise<Group[]> {
    return getGroupCollection().find({}).sort({ _id: 1 }).toArray();
  }

  async findApproved(): Promise<Group[]> {
    return getGroupCollection().find({ status: "approved" }).toArray();
  }

  /** Approved groups where `/casino enable` is on. */
  async findApprovedWithCasino(): Promise<Group[]> {
    return getGroupCollection()
      .find({ status: "approved", casinoEnabled: true, botEnabled: { $ne: false } })
      .toArray();
  }

  /**
   * Marks today's ranking payout for a group.
   * @returns true if this call claimed the day.
   */
  async claimRankRewardDay(
    whatsappId: string,
    now: Date = new Date(),
  ): Promise<boolean> {
    const dayStart = startOfDayInBogota(now);
    const updated = await getGroupCollection().findOneAndUpdate(
      {
        whatsappId,
        status: "approved",
        casinoEnabled: true,
        botEnabled: { $ne: false },
        $or: [
          { lastRankRewardAt: { $exists: false } },
          { lastRankRewardAt: null },
          { lastRankRewardAt: { $lt: dayStart } },
        ],
      },
      { $set: { lastRankRewardAt: now } },
      { returnDocument: "after" },
    );
    return updated != null;
  }

  /**
   * Finds a group by its WhatsApp identifier.
   *
   * - Creates the group if it does not already exist.
   * - Returns the existing or newly created group document.
   *
   * @param group - Group information used for creation.
   * @returns The existing or created group document.
   */
  async findOrCreate(group: Group) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId: group.whatsappId },
      {
        $setOnInsert: { ...group },
      },
      { upsert: true, returnDocument: "after" },
    );
  }

  async updateStatus(
    whatsappId: string,
    status: GroupStatus,
    resolvedBy: string,
  ) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $set: { status, resolvedAt: new Date(), resolvedBy } },
      { returnDocument: "after" },
    );
  }

  async setCommandOverride(
    whatsappId: string,
    command: string,
    override: CommandOverride,
  ) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $set: { [`commandOverrides.${command}`]: override } },
      { returnDocument: "after" },
    );
  }

  async setLastResetAt(whatsappId: string, date: Date = new Date()) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $set: { lastResetAt: date } },
      { returnDocument: "after" },
    );
  }

  async setCasinoEnabled(whatsappId: string, enabled: boolean) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $set: { casinoEnabled: enabled } },
      { returnDocument: "after" },
    );
  }

  async setBotEnabled(whatsappId: string, enabled: boolean) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $set: { botEnabled: enabled } },
      { returnDocument: "after" },
    );
  }

  isBotEnabled(group: Group | null | undefined): boolean {
    return group?.botEnabled !== false;
  }

  isCasinoEnabled(group: Group | null | undefined): boolean {
    return group?.casinoEnabled === true;
  }

  isMuted(group: Group | null | undefined, whatsappId: string): boolean {
    return group?.mutedJids?.includes(whatsappId) === true;
  }

  isMimicked(group: Group | null | undefined, whatsappId: string): boolean {
    return group?.mimickedJids?.includes(whatsappId) === true;
  }

  async addMuted(whatsappId: string, userJid: string) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $addToSet: { mutedJids: userJid } },
      { returnDocument: "after" },
    );
  }

  async removeMuted(whatsappId: string, userJid: string) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $pull: { mutedJids: userJid } },
      { returnDocument: "after" },
    );
  }

  async addMimicked(whatsappId: string, userJid: string) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $addToSet: { mimickedJids: userJid } },
      { returnDocument: "after" },
    );
  }

  async removeMimicked(whatsappId: string, userJid: string) {
    return getGroupCollection().findOneAndUpdate(
      { whatsappId },
      { $pull: { mimickedJids: userJid } },
      { returnDocument: "after" },
    );
  }
}
