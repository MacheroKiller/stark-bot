import type { Collection, Filter, UpdateFilter } from "mongodb";
import { Service } from "../../../framework/container";
import { regeneratedHp } from "../../../core/player/hp-regen";
import { DEFAULT_PLAYER_HP, type User } from "../../interfaces/user.interface";
import { getUserCollection } from "../../models/user.model";
import { missingPlayerFields, playerInsertDefaults } from "./player.document";
import { CLEAR_HP_REGEN, knockoutUpdate } from "./player.hp";

export type UserCollectionProvider = () => Collection<User>;

/**
 * Owns the player part of the user document: creating it, backfilling legacy
 * fields and writing to it. Combat, inventory and fishing services go through
 * here instead of touching the collection themselves.
 */
@Service()
export class PlayerService {
  constructor(
    private readonly users: UserCollectionProvider = getUserCollection,
  ) {}

  /**
   * Returns the player document for a user in a group.
   *
   * - Creates the user with default HP / empty inventory if missing.
   * - Backfills player fields for legacy users that lack them.
   * - Applies pending HP regeneration.
   */
  async findOrCreatePlayer(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<User> {
    const user = await this.users().findOneAndUpdate(
      { whatsappId, groupWhatsappId },
      {
        $setOnInsert: {
          ...playerInsertDefaults(whatsappId, groupWhatsappId),
          totalMessagesSent: 0,
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    if (!user) {
      throw new Error(
        `Failed to findOrCreatePlayer for ${whatsappId} in ${groupWhatsappId}`,
      );
    }

    const patch = missingPlayerFields(user);
    if (Object.keys(patch).length === 0) return this.materializeHp(user);

    const patched = await this.update(
      groupWhatsappId,
      whatsappId,
      { $set: patch },
      "backfill player fields",
    );
    return this.materializeHp(patched);
  }

  /** Updates the player and returns it; throws if the document is missing. */
  async update(
    groupWhatsappId: string,
    whatsappId: string,
    update: UpdateFilter<User>,
    action: string,
  ): Promise<User> {
    const user = await this.updateIf(groupWhatsappId, whatsappId, {}, update);
    if (!user) {
      throw new Error(
        `Failed to ${action} for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return user;
  }

  /**
   * Updates the player only if it also matches `condition`.
   * @returns The updated player, or `null` if nothing matched.
   */
  async updateIf(
    groupWhatsappId: string,
    whatsappId: string,
    condition: Filter<User>,
    update: UpdateFilter<User>,
  ): Promise<User | null> {
    return this.users().findOneAndUpdate(
      { whatsappId, groupWhatsappId, ...condition },
      update,
      { returnDocument: "after" },
    );
  }

  /** Brings HP up to date with a knockout regeneration in progress. */
  private async materializeHp(
    user: User,
    now: Date = new Date(),
  ): Promise<User> {
    const { groupWhatsappId, whatsappId } = user;
    const until = user.hpRegenUntil ? new Date(user.hpRegenUntil) : null;

    if (user.hp <= 0 && !until) {
      return this.update(
        groupWhatsappId,
        whatsappId,
        knockoutUpdate(now),
        "beginHpRegen",
      );
    }

    if (!until) return user;

    if (now.getTime() >= until.getTime()) {
      const restored = await this.updateIf(
        groupWhatsappId,
        whatsappId,
        {},
        {
          $set: { hp: DEFAULT_PLAYER_HP },
          $unset: CLEAR_HP_REGEN,
        },
      );
      return restored ?? { ...user, hp: DEFAULT_PLAYER_HP, hpRegenUntil: null };
    }

    const from = user.hpRegenFrom ? new Date(user.hpRegenFrom) : now;
    const startHp =
      typeof user.hpRegenStartHp === "number" ? user.hpRegenStartHp : user.hp;
    const hp = regeneratedHp(startHp, from, until, now);
    if (hp === user.hp) return user;

    const updated = await this.updateIf(
      groupWhatsappId,
      whatsappId,
      {},
      {
        $set: { hp },
      },
    );
    return updated ?? { ...user, hp };
  }
}
