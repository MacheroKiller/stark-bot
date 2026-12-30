import { Service } from "../../../framework/container";
import type { User } from "../../interfaces/user.interface";
import { getUserCollection } from "../../models/user.model";
import { playerInsertDefaults } from "../PlayerService/player.document";
import { PlayerService } from "../PlayerService/player.service";
import { CombatService } from "../CombatService/combat.service";
import { FishingService } from "../FishingService/fishing.service";
import { InventoryService } from "../InventoryService/inventory.service";

/**
 * Service responsible for managing users stored in the database.
 *
 * Responsibilities:
 * - Create users when they do not exist.
 * - Track the total number of messages sent.
 * - Retrieve user rankings.
 * - Manage administrator status.
 * - Ensure player fields (hp / inventory) exist.
 */
@Service(PlayerService, CombatService, InventoryService, FishingService)
export class UserService {
  constructor(
    private readonly players: PlayerService = new PlayerService(),
    private readonly combat: CombatService = new CombatService(players),
    private readonly inventory: InventoryService = new InventoryService(
      players,
    ),
    private readonly fishing: FishingService = new FishingService(players),
  ) {}

  /**
   * Finds a user by WhatsApp and group identifiers.
   *
   * - Creates the user if it does not exist.
   * - Increments the total message counter.
   * - Returns the updated user document.
   *
   * @param whatsappId - User WhatsApp identifier.
   * @param groupWhatsappId - WhatsApp group identifier.
   * @returns The created or updated user document.
   */
  async findOrCreateAndIncrement(whatsappId: string, groupWhatsappId: string) {
    return getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      {
        $setOnInsert: playerInsertDefaults(whatsappId, groupWhatsappId),
        $inc: {
          totalMessagesSent: 1,
        },
      },
      {
        upsert: true,
        returnDocument: "after",
      },
    );
  }

  /**
   * Returns the player document for a user in a group.
   *
   * - Creates the user with default HP / empty hand if missing.
   * - Backfills `hp` and `inventory` for legacy users that lack them.
   */
  async findOrCreatePlayer(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<User> {
    return this.players.findOrCreatePlayer(groupWhatsappId, whatsappId);
  }

  /**
   * Retrieves the top five users with the highest message count
   * in a specific WhatsApp group.
   *
   * @param groupWhatsappId - WhatsApp group identifier.
   * @returns An array containing the top message senders.
   */
  async getTopMessageSenders(groupWhatsappId: string): Promise<User[]> {
    return getUserCollection()
      .find({ groupWhatsappId })
      .sort({ totalMessagesSent: -1 })
      .limit(5)
      .toArray();
  }

  /** Message ranking used by the daily reward, highest count first. */
  async getMessageRanking(
    groupWhatsappId: string,
    limit: number,
  ): Promise<User[]> {
    return getUserCollection()
      .find({ groupWhatsappId, totalMessagesSent: { $gt: 0 } })
      .sort({ totalMessagesSent: -1, whatsappId: 1 })
      .limit(limit)
      .toArray();
  }

  /**
   * Finds a specific user within a WhatsApp group.
   *
   * @param groupWhatsappId - WhatsApp group identifier.
   * @param whatsappId - User WhatsApp identifier.
   * @returns The matching user or null if no user is found.
   */
  async findUser(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<User | null> {
    return getUserCollection().findOne({ whatsappId, groupWhatsappId });
  }

  /**
   * Finds a group of users within a WhatsApp group.
   *
   * @param groupWhatsappId - WhatsApp group identifier.
   * @param whatsappId[] - User WhatsApp identifier.
   * @returns The matching user or null if no user is found.
   */
  async findUserList(
    groupWhatsappId: string,
    whatsappId: string[],
  ): Promise<User[]> {
    return getUserCollection()
      .find({
        groupWhatsappId,
        whatsappId: { $in: whatsappId },
      })
      .toArray();
  }

  /**
   * Finds the user at the specified ranking position within a group.
   *
   * Rankings are based on the total number of messages sent in descending
   * order (highest message count first). The first position is `1`; position
   * `0` is considered invalid.
   *
   * Returns the user together with their ranking position and total messages.
   *
   * @param groupWhatsappId - WhatsApp group identifier.
   * @param position - Ranking position to retrieve (starting from 1).
   * @returns The ranked user, or `null` if no user exists at that position.
   */
  async findUserByPosition(groupWhatsappId: string, position: number) {
    if (position < 1) {
      return null;
    }

    const user = await getUserCollection()
      .find({ groupWhatsappId })
      .sort({ totalMessagesSent: -1 })
      .skip(position - 1)
      .limit(1)
      .next();

    if (!user) {
      return null;
    }

    return {
      ...user,
      position,
    };
  }

  async findUserPositionList(
    groupWhatsappId: string,
    whatsappIds: string[],
  ): Promise<Map<string, number>> {
    const ranking = await getUserCollection()
      .find({ groupWhatsappId })
      .sort({ totalMessagesSent: -1 })
      .project({ whatsappId: 1, totalMessagesSent: 1 })
      .toArray();

    const positions = new Map<string, number>();

    ranking.forEach((user, index) => {
      positions.set(user.whatsappId, index + 1);
    });

    const result = new Map<string, number>();

    for (const whatsappId of whatsappIds) {
      const position = positions.get(whatsappId);

      if (position !== undefined) {
        result.set(whatsappId, position);
      }
    }

    return result;
  }

  /**
   * Updates the administrator status of multiple users.
   *
   * - Creates users if they do not exist.
   * - Updates the administrator flag.
   * - Executes all updates as a single bulk operation.
   *
   * @param groupWhatsappId - WhatsApp group identifier.
   * @param updates - List of administrator status updates.
   */
  async setAdminStatus(
    groupWhatsappId: string,
    updates: { whatsappId: string; isAdmin: boolean }[],
  ) {
    if (updates.length === 0) return;

    const ops = updates.map(({ whatsappId, isAdmin }) => {
      // `isAdmin` must not appear in both $setOnInsert and $set: MongoDB
      // rejects the whole update with a path conflict (code 40).
      const { isAdmin: _ignored, ...insertDefaults } = playerInsertDefaults(
        whatsappId,
        groupWhatsappId,
      );
      return {
        updateOne: {
          filter: { whatsappId, groupWhatsappId },
          update: {
            $setOnInsert: insertDefaults,
            $set: { isAdmin },
            // Only current members get here.
            $unset: { leftAt: "" as const },
          },
          upsert: true,
        },
      };
    });

    await getUserCollection().bulkWrite(ops);
  }

  /**
   * Clears the administrator flag for every user in the group whose id is not
   * in `adminIds` (e.g. users demoted or removed while the bot was offline).
   *
   * @returns The number of users whose flag was cleared.
   */
  async revokeAdminsExcept(
    groupWhatsappId: string,
    adminIds: string[],
  ): Promise<number> {
    const result = await getUserCollection().updateMany(
      {
        groupWhatsappId,
        isAdmin: true,
        whatsappId: { $nin: adminIds },
      },
      { $set: { isAdmin: false } },
    );

    return result.modifiedCount;
  }

  /**
   * Resets the message counter for every user in a WhatsApp group.
   *
   * Sets the `totalMessagesSent` field to `0` for all users that belong
   * to the specified group.
   *
   * @param groupWhatsappId - WhatsApp group identifier.
   * @returns The number of users whose message counter was modified.
   */
  async resetTotalMessagesSent(groupWhatsappId: string): Promise<number> {
    const result = await getUserCollection().updateMany(
      { groupWhatsappId },
      {
        $set: {
          totalMessagesSent: 0,
        },
      },
    );

    return result.modifiedCount;
  }

  async findInactiveUsers(
    groupWhatsappId: string,
    maxMessages: number,
  ): Promise<User[]> {
    return getUserCollection()
      .find({
        groupWhatsappId,
        isAdmin: { $ne: true },
        totalMessagesSent: { $lt: maxMessages },
        leftAt: { $exists: false },
      })
      .toArray();
  }

  /**
   * Someone left the group: message count and admin flag start over, but the
   * player (inventory, rod, XP, weapons…) is kept in case they come back.
   */
  async markUsersLeft(
    groupWhatsappId: string,
    whatsappIds: string[],
    now: Date = new Date(),
  ): Promise<void> {
    if (whatsappIds.length === 0) return;

    await getUserCollection().updateMany(
      { groupWhatsappId, whatsappId: { $in: whatsappIds } },
      { $set: { leftAt: now, totalMessagesSent: 0, isAdmin: false } },
    );
  }

  /** Undoes the "left" mark when someone re-joins the group. */
  async markUsersReturned(
    groupWhatsappId: string,
    whatsappIds: string[],
  ): Promise<void> {
    if (whatsappIds.length === 0) return;

    await getUserCollection().updateMany(
      { groupWhatsappId, whatsappId: { $in: whatsappIds } },
      { $unset: { leftAt: "" } },
    );
  }

  async setTotalMessagesSent(
    groupWhatsappId: string,
    whatsappId: string,
    value: number,
  ) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`Invalid message count: ${value}`);
    }
    return getUserCollection().updateOne(
      { whatsappId, groupWhatsappId },
      {
        $set: { totalMessagesSent: value },
        $setOnInsert: playerInsertDefaults(whatsappId, groupWhatsappId),
      },
      { upsert: true },
    );
  }

  // Temporary delegates while callers move to the domain services.
  setHandWeapon(...args: Parameters<CombatService["setHandWeapon"]>) {
    return this.combat.setHandWeapon(...args);
  }

  damageHp(...args: Parameters<CombatService["damageHp"]>) {
    return this.combat.damageHp(...args);
  }

  healHp(...args: Parameters<CombatService["healHp"]>) {
    return this.combat.healHp(...args);
  }

  addPotion(...args: Parameters<InventoryService["addPotion"]>) {
    return this.inventory.addPotion(...args);
  }

  consumePotion(...args: Parameters<InventoryService["consumePotion"]>) {
    return this.inventory.consumePotion(...args);
  }

  addDrug(...args: Parameters<InventoryService["addDrug"]>) {
    return this.inventory.addDrug(...args);
  }

  consumeDrug(...args: Parameters<InventoryService["consumeDrug"]>) {
    return this.inventory.consumeDrug(...args);
  }

  addLuxury(...args: Parameters<InventoryService["addLuxury"]>) {
    return this.inventory.addLuxury(...args);
  }

  removeLuxury(...args: Parameters<InventoryService["removeLuxury"]>) {
    return this.inventory.removeLuxury(...args);
  }

  setFishingRod(...args: Parameters<FishingService["setFishingRod"]>) {
    return this.fishing.setFishingRod(...args);
  }

  setFishingRodWithEnchants(
    ...args: Parameters<FishingService["setFishingRodWithEnchants"]>
  ) {
    return this.fishing.setFishingRodWithEnchants(...args);
  }

  setHasAnvil(...args: Parameters<FishingService["setHasAnvil"]>) {
    return this.fishing.setHasAnvil(...args);
  }

  applyEnchantBook(...args: Parameters<FishingService["applyEnchantBook"]>) {
    return this.fishing.applyEnchantBook(...args);
  }

  combineEnchantBooks(
    ...args: Parameters<FishingService["combineEnchantBooks"]>
  ) {
    return this.fishing.combineEnchantBooks(...args);
  }

  addFishLoot(...args: Parameters<FishingService["addFishLoot"]>) {
    return this.fishing.addFishLoot(...args);
  }

  addEnchantBook(...args: Parameters<FishingService["addEnchantBook"]>) {
    return this.fishing.addEnchantBook(...args);
  }

  removeEnchantBook(...args: Parameters<FishingService["removeEnchantBook"]>) {
    return this.fishing.removeEnchantBook(...args);
  }

  removeFishLoot(...args: Parameters<FishingService["removeFishLoot"]>) {
    return this.fishing.removeFishLoot(...args);
  }

  addFishingXp(...args: Parameters<FishingService["addFishingXp"]>) {
    return this.fishing.addFishingXp(...args);
  }

  clearFishLoot(...args: Parameters<FishingService["clearFishLoot"]>) {
    return this.fishing.clearFishLoot(...args);
  }
}
