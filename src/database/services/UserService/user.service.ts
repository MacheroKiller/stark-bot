import type {
  InventoryItem,
  User,
} from "../../interfaces/user.interface";
import { DEFAULT_PLAYER_HP } from "../../interfaces/user.interface";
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
  };
}

function playerInsertDefaults(whatsappId: string, groupWhatsappId: string) {
  return {
    whatsappId,
    groupWhatsappId,
    isAdmin: false,
    hp: DEFAULT_PLAYER_HP,
    inventory: { hand: [], potions: [], drugs: [] },
    ownedWeaponIds: [] as string[],
    ownedLuxuryIds: [] as string[],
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
    const needsOwnedWeapons = !Array.isArray(user.ownedWeaponIds);
    const needsOwnedLuxuries = !Array.isArray(user.ownedLuxuryIds);

    if (
      !needsHp &&
      !needsHand &&
      !needsPotions &&
      !needsDrugs &&
      !needsOwnedWeapons &&
      !needsOwnedLuxuries
    ) {
      return this.materializeHp(user);
    }

    const patch: Record<string, unknown> = {};
    if (needsHp) patch.hp = DEFAULT_PLAYER_HP;
    if (needsHand && needsPotions && needsDrugs) {
      patch.inventory = emptyInventory();
    } else {
      if (needsHand) patch["inventory.hand"] = [];
      if (needsPotions) patch["inventory.potions"] = [];
      if (needsDrugs) patch["inventory.drugs"] = [];
    }
    if (needsOwnedWeapons) patch.ownedWeaponIds = [];
    if (needsOwnedLuxuries) patch.ownedLuxuryIds = [];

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
}
