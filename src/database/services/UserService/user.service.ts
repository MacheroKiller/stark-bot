import type {
  InventoryItem,
  RodEnchantments,
  RodEnchantLevel,
  User,
} from "../../interfaces/user.interface";
import {
  DEFAULT_PLAYER_HP,
  DEFAULT_ROD_ENCHANTMENTS,
} from "../../interfaces/user.interface";
import { getUserCollection } from "../../models/user.model";
import { clampHp, roundHp } from "../../../core/player/body-parts";
import {
  isHpRegenerating,
  nextDayStartInBogota,
  regeneratedHp,
} from "../../../core/player/hp-regen";

const CLEAR_HP_REGEN = {
  hpRegenUntil: "" as const,
  hpRegenFrom: "" as const,
  hpRegenStartHp: "" as const,
};

function emptyInventory() {
  return {
    hand: [] as InventoryItem[],
    potions: [] as { id: string; qty: number }[],
    drugs: [] as { id: string; qty: number }[],
    fish: [] as { id: string; qty: number }[],
    enchantBooks: [] as { id: string; qty: number }[],
    fishingRod: null as InventoryItem | null,
  };
}

function playerInsertDefaults(whatsappId: string, groupWhatsappId: string) {
  return {
    whatsappId,
    groupWhatsappId,
    isAdmin: false,
    hp: DEFAULT_PLAYER_HP,
    inventory: emptyInventory(),
    ownedWeaponIds: [] as string[],
    ownedLuxuryIds: [] as string[],
    hasAnvil: false,
    rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
    fishingXp: 0,
  };
}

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
export class UserService {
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
    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      {
        $setOnInsert: {
          ...playerInsertDefaults(whatsappId, groupWhatsappId),
          totalMessagesSent: 0,
        },
      },
      {
        upsert: true,
        returnDocument: "after",
      },
    );

    if (!user) {
      throw new Error(
        `Failed to findOrCreatePlayer for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    const needsHp = typeof user.hp !== "number";
    const needsHand = !user.inventory || !Array.isArray(user.inventory.hand);
    const needsPotions =
      !user.inventory || !Array.isArray(user.inventory.potions);
    const needsDrugs =
      !user.inventory || !Array.isArray(user.inventory.drugs);
    const needsFish =
      !user.inventory || !Array.isArray(user.inventory.fish);
    const needsEnchantBooks =
      !user.inventory || !Array.isArray(user.inventory.enchantBooks);
    const needsFishingRod =
      !user.inventory ||
      (user.inventory.fishingRod !== null &&
        typeof user.inventory.fishingRod !== "object");
    const needsOwnedWeapons = !Array.isArray(user.ownedWeaponIds);
    const needsOwnedLuxuries = !Array.isArray(user.ownedLuxuryIds);
    const needsAnvil = typeof user.hasAnvil !== "boolean";
    const needsRodEnchants =
      !user.rodEnchantments ||
      typeof user.rodEnchantments.luckOfTheSea !== "number" ||
      typeof user.rodEnchantments.lure !== "number";
    const needsFishingXp = typeof user.fishingXp !== "number";

    // fishingRod missing (undefined) still needs backfill to null
    const needsFishingRodField =
      !user.inventory || !("fishingRod" in user.inventory);

    if (
      !needsHp &&
      !needsHand &&
      !needsPotions &&
      !needsDrugs &&
      !needsFish &&
      !needsEnchantBooks &&
      !needsFishingRod &&
      !needsFishingRodField &&
      !needsOwnedWeapons &&
      !needsOwnedLuxuries &&
      !needsAnvil &&
      !needsRodEnchants &&
      !needsFishingXp
    ) {
      return this.materializeHp(user);
    }

    const patch: Record<string, unknown> = {};
    if (needsHp) patch.hp = DEFAULT_PLAYER_HP;
    if (
      needsHand &&
      needsPotions &&
      needsDrugs &&
      needsFish &&
      needsEnchantBooks &&
      needsFishingRodField
    ) {
      patch.inventory = emptyInventory();
    } else {
      if (needsHand) patch["inventory.hand"] = [];
      if (needsPotions) patch["inventory.potions"] = [];
      if (needsDrugs) patch["inventory.drugs"] = [];
      if (needsFish) patch["inventory.fish"] = [];
      if (needsEnchantBooks) patch["inventory.enchantBooks"] = [];
      if (needsFishingRod || needsFishingRodField) {
        patch["inventory.fishingRod"] = null;
      }
    }
    if (needsOwnedWeapons) patch.ownedWeaponIds = [];
    if (needsOwnedLuxuries) patch.ownedLuxuryIds = [];
    if (needsAnvil) patch.hasAnvil = false;
    if (needsRodEnchants) {
      patch.rodEnchantments = { ...DEFAULT_ROD_ENCHANTMENTS };
    }
    if (needsFishingXp) patch.fishingXp = 0;

    const patched = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: patch },
      { returnDocument: "after" },
    );

    if (!patched) {
      throw new Error(
        `Failed to backfill player fields for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return this.materializeHp(patched);
  }

  /** Restores HP, inventory, weapons and luxuries for every player in a group. */
  async resetGroupPlayers(groupWhatsappId: string): Promise<void> {
    await getUserCollection().updateMany(
      { groupWhatsappId },
      {
        $set: {
          hp: DEFAULT_PLAYER_HP,
          inventory: emptyInventory(),
          ownedWeaponIds: [],
          ownedLuxuryIds: [],
          hasAnvil: false,
          rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
          fishingXp: 0,
        },
        $unset: {
          hpRegenUntil: "",
          hpRegenFrom: "",
          hpRegenStartHp: "",
        },
      },
    );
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

  async getMessageLeader(groupWhatsappId: string): Promise<User | null> {
    return getUserCollection()
      .find({ groupWhatsappId, totalMessagesSent: { $gt: 0 } })
      .sort({ totalMessagesSent: -1, whatsappId: 1 })
      .limit(1)
      .next();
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
      })
      .toArray();
  }

  async deleteUsers(groupWhatsappId: string, whatsappIds: string[]) {
    if (whatsappIds.length === 0) return { deletedCount: 0 };

    return getUserCollection().deleteMany({
      groupWhatsappId,
      whatsappId: { $in: whatsappIds },
    });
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

  /**
   * Replaces the player's hand with a single weapon item
   * and unlocks it in progressive purchase history.
   */
  async setHandWeapon(
    groupWhatsappId: string,
    whatsappId: string,
    item: InventoryItem,
  ): Promise<User> {
    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      {
        $set: {
          "inventory.hand": [item],
        },
        $addToSet: {
          ownedWeaponIds: item.id,
        },
      },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to setHandWeapon for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /**
   * Applies knockout regeneration so stored HP matches the current time.
   * HP climbs from the last checkpoint to full at the next Bogota day.
   */
  private async materializeHp(user: User, now: Date = new Date()): Promise<User> {
    const until = user.hpRegenUntil ? new Date(user.hpRegenUntil) : null;

    if (user.hp <= 0 && !until) {
      return this.beginHpRegen(user.groupWhatsappId, user.whatsappId, now);
    }

    if (!until) return user;

    if (now.getTime() >= until.getTime()) {
      const restored = await getUserCollection().findOneAndUpdate(
        { whatsappId: user.whatsappId, groupWhatsappId: user.groupWhatsappId },
        {
          $set: { hp: DEFAULT_PLAYER_HP },
          $unset: CLEAR_HP_REGEN,
        },
        { returnDocument: "after" },
      );
      return restored ?? { ...user, hp: DEFAULT_PLAYER_HP, hpRegenUntil: null };
    }

    const from = user.hpRegenFrom ? new Date(user.hpRegenFrom) : now;
    const startHp =
      typeof user.hpRegenStartHp === "number" ? user.hpRegenStartHp : user.hp;
    const hp = regeneratedHp(startHp, from, until, now);
    if (hp === user.hp) return user;

    const updated = await getUserCollection().findOneAndUpdate(
      { whatsappId: user.whatsappId, groupWhatsappId: user.groupWhatsappId },
      { $set: { hp } },
      { returnDocument: "after" },
    );
    return updated ?? { ...user, hp };
  }

  private async beginHpRegen(
    groupWhatsappId: string,
    whatsappId: string,
    now: Date,
  ): Promise<User> {
    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      {
        $set: {
          hp: 0,
          hpRegenFrom: now,
          hpRegenUntil: nextDayStartInBogota(now),
          hpRegenStartHp: 0,
        },
      },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to beginHpRegen for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /**
   * Subtracts HP (1 decimal) and clamps at 0.
   * Reaching 0 starts regeneration until the next Bogota day.
   * @returns Updated user.
   */
  async damageHp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    now: Date = new Date(),
  ): Promise<User> {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid damage amount: ${amount}`);
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const nextHp = clampHp(roundHp(player.hp - amount));

    if (nextHp <= 0) {
      return this.beginHpRegen(groupWhatsappId, whatsappId, now);
    }

    const regenerating = isHpRegenerating(player.hpRegenUntil, now);
    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      regenerating
        ? {
            $set: {
              hp: nextHp,
              hpRegenFrom: now,
              hpRegenStartHp: nextHp,
            },
          }
        : { $set: { hp: nextHp } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to damageHp for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /**
   * Adds HP (1 decimal) and clamps at max (100).
   * Full heal ends knockout regeneration.
   */
  async healHp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    now: Date = new Date(),
  ): Promise<User> {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid heal amount: ${amount}`);
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const nextHp = clampHp(roundHp(player.hp + amount));
    const regenerating = isHpRegenerating(player.hpRegenUntil, now);

    const update =
      nextHp >= DEFAULT_PLAYER_HP
        ? {
            $set: { hp: nextHp },
            $unset: CLEAR_HP_REGEN,
          }
        : regenerating || player.hp <= 0
          ? {
              $set: {
                hp: nextHp,
                hpRegenFrom: now,
                hpRegenStartHp: nextHp,
                ...(player.hpRegenUntil
                  ? {}
                  : { hpRegenUntil: nextDayStartInBogota(now) }),
              },
            }
          : { $set: { hp: nextHp } };

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      update,
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to healHp for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /** Adds `qty` of a potion id to the player's potion bag. */
  async addPotion(
    groupWhatsappId: string,
    whatsappId: string,
    potionId: string,
    qty = 1,
  ): Promise<User> {
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      throw new Error(`Invalid potion qty: ${qty}`);
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const potions = [...(player.inventory.potions ?? [])];
    const existing = potions.find((p) => p.id === potionId);
    if (existing) {
      existing.qty += qty;
    } else {
      potions.push({ id: potionId, qty });
    }

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.potions": potions } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to addPotion for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /**
   * Consumes 1 potion by id.
   * @returns Updated user, or `null` if the player does not have it.
   */
  async consumePotion(
    groupWhatsappId: string,
    whatsappId: string,
    potionId: string,
  ): Promise<User | null> {
    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const potions = [...(player.inventory.potions ?? [])];
    const existing = potions.find((p) => p.id === potionId);
    if (!existing || existing.qty < 1) {
      return null;
    }

    existing.qty -= 1;
    const next = potions.filter((p) => p.qty > 0);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.potions": next } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to consumePotion for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /** Adds `qty` of a drug id to the player's drug bag. */
  async addDrug(
    groupWhatsappId: string,
    whatsappId: string,
    drugId: string,
    qty = 1,
  ): Promise<User> {
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      throw new Error(`Invalid drug qty: ${qty}`);
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const drugs = [...(player.inventory.drugs ?? [])];
    const existing = drugs.find((d) => d.id === drugId);
    if (existing) {
      existing.qty += qty;
    } else {
      drugs.push({ id: drugId, qty });
    }

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.drugs": drugs } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to addDrug for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /**
   * Consumes 1 drug by id.
   * @returns Updated user, or `null` if the player does not have it.
   */
  async consumeDrug(
    groupWhatsappId: string,
    whatsappId: string,
    drugId: string,
  ): Promise<User | null> {
    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const drugs = [...(player.inventory.drugs ?? [])];
    const existing = drugs.find((d) => d.id === drugId);
    if (!existing || existing.qty < 1) {
      return null;
    }

    existing.qty -= 1;
    const next = drugs.filter((d) => d.qty > 0);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.drugs": next } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to consumeDrug for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return user;
  }

  /**
   * Unlocks a luxury id once.
   * @returns Updated user, or `null` if that id is already owned.
   */
  async addLuxury(
    groupWhatsappId: string,
    whatsappId: string,
    luxuryId: string,
  ): Promise<User | null> {
    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    if ((player.ownedLuxuryIds ?? []).includes(luxuryId)) {
      return null;
    }

    return getUserCollection().findOneAndUpdate(
      {
        whatsappId,
        groupWhatsappId,
        ownedLuxuryIds: { $ne: luxuryId },
      },
      { $addToSet: { ownedLuxuryIds: luxuryId } },
      { returnDocument: "after" },
    );
  }

  /**
   * Removes a luxury id the player owns.
   * @returns Updated user, or `null` if they do not have it.
   */
  async removeLuxury(
    groupWhatsappId: string,
    whatsappId: string,
    luxuryId: string,
  ): Promise<User | null> {
    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    return getUserCollection().findOneAndUpdate(
      {
        whatsappId,
        groupWhatsappId,
        ownedLuxuryIds: luxuryId,
      },
      { $pull: { ownedLuxuryIds: luxuryId } },
      { returnDocument: "after" },
    );
  }

  /**
   * Equips a fishing rod and clears rod enchantments (new rod = fresh enchants).
   */
  async setFishingRod(
    groupWhatsappId: string,
    whatsappId: string,
    item: InventoryItem,
  ): Promise<User> {
    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      {
        $set: {
          "inventory.fishingRod": item,
          rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
        },
      },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to setFishingRod for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return user;
  }

  /** Marks the fishing anvil as owned (once). */
  async setHasAnvil(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<User> {
    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { hasAnvil: true } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to setHasAnvil for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return user;
  }

  async setRodEnchantments(
    groupWhatsappId: string,
    whatsappId: string,
    enchants: RodEnchantments,
  ): Promise<User> {
    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { rodEnchantments: enchants } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to setRodEnchantments for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return user;
  }

  /**
   * Raises Luck of the Sea or Lure by one level (max 3).
   * @returns Updated user, or `null` if already at max.
   */
  async upgradeRodEnchant(
    groupWhatsappId: string,
    whatsappId: string,
    kind: "luck" | "lure",
  ): Promise<User | null> {
    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const current = player.rodEnchantments ?? { ...DEFAULT_ROD_ENCHANTMENTS };
    const key = kind === "luck" ? "luckOfTheSea" : "lure";
    const level = current[key] as RodEnchantLevel;
    if (level >= 3) return null;

    const next: RodEnchantments = {
      ...current,
      [key]: (level + 1) as RodEnchantLevel,
    };
    return this.setRodEnchantments(groupWhatsappId, whatsappId, next);
  }

  async addFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
    lootId: string,
    qty = 1,
  ): Promise<User> {
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error("qty must be a positive integer");
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const fish = [...(player.inventory.fish ?? [])];
    const existing = fish.find((stack) => stack.id === lootId);
    if (existing) {
      existing.qty += qty;
    } else {
      fish.push({ id: lootId, qty });
    }

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.fish": fish } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to addFishLoot for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return user;
  }

  async addEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    bookId: string,
    qty = 1,
  ): Promise<User> {
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error("qty must be a positive integer");
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const books = [...(player.inventory.enchantBooks ?? [])];
    const existing = books.find((stack) => stack.id === bookId);
    if (existing) {
      existing.qty += qty;
    } else {
      books.push({ id: bookId, qty });
    }

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.enchantBooks": books } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to addEnchantBook for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return user;
  }

  /**
   * Removes one enchant book stack unit.
   * @returns Updated user, or `null` if the player does not have the book.
   */
  async removeEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    bookId: string,
    qty = 1,
  ): Promise<User | null> {
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error("qty must be a positive integer");
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const books = [...(player.inventory.enchantBooks ?? [])];
    const idx = books.findIndex((stack) => stack.id === bookId);
    if (idx < 0 || books[idx]!.qty < qty) return null;

    const nextQty = books[idx]!.qty - qty;
    const next =
      nextQty <= 0
        ? books.filter((_, i) => i !== idx)
        : books.map((stack, i) =>
            i === idx ? { ...stack, qty: nextQty } : stack,
          );

    return getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.enchantBooks": next } },
      { returnDocument: "after" },
    );
  }

  /**
   * Removes up to `qty` of a loot stack.
   * @returns Updated user, or `null` if not enough qty.
   */
  async removeFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
    lootId: string,
    qty = 1,
  ): Promise<User | null> {
    if (!Number.isInteger(qty) || qty < 1) {
      throw new Error("qty must be a positive integer");
    }

    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const fish = [...(player.inventory.fish ?? [])];
    const idx = fish.findIndex((stack) => stack.id === lootId);
    if (idx < 0 || fish[idx]!.qty < qty) return null;

    const nextQty = fish[idx]!.qty - qty;
    const next =
      nextQty <= 0
        ? fish.filter((_, i) => i !== idx)
        : fish.map((stack, i) =>
            i === idx ? { ...stack, qty: nextQty } : stack,
          );

    return getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.fish": next } },
      { returnDocument: "after" },
    );
  }

  /** Clears all fishing loot stacks and returns what was removed. */
  /**
   * Adds fishing XP and returns the updated total.
   */
  async addFishingXp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
  ): Promise<{ gained: number; total: number; user: User }> {
    if (!Number.isInteger(amount) || amount < 1) {
      throw new Error("amount must be a positive integer");
    }

    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $inc: { fishingXp: amount } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to addFishingXp for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    return {
      gained: amount,
      total: user.fishingXp ?? amount,
      user,
    };
  }

  /**
   * Spends fishing XP if the player has enough.
   * @returns Updated user, or `null` if insufficient XP.
   */
  async spendFishingXp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
  ): Promise<User | null> {
    if (!Number.isInteger(amount) || amount < 1) {
      throw new Error("amount must be a positive integer");
    }

    await this.findOrCreatePlayer(groupWhatsappId, whatsappId);

    return getUserCollection().findOneAndUpdate(
      {
        whatsappId,
        groupWhatsappId,
        fishingXp: { $gte: amount },
      },
      { $inc: { fishingXp: -amount } },
      { returnDocument: "after" },
    );
  }

  async clearFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<{ removed: { id: string; qty: number }[]; user: User }> {
    const player = await this.findOrCreatePlayer(groupWhatsappId, whatsappId);
    const removed = [...(player.inventory.fish ?? [])];

    const user = await getUserCollection().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      { $set: { "inventory.fish": [] } },
      { returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to clearFishLoot for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return { removed, user };
  }
}
