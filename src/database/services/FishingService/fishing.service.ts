import { MongoServerError } from "mongodb";
import type { Collection, Filter, UpdateFilter } from "mongodb";
import { Service } from "../../../framework/container";
import {
  DEFAULT_ROD_ENCHANTMENTS,
  type FishingProfile,
  type RodEnchantments,
} from "../../interfaces/fishing-profile.interface";
import type { PotionStack, User } from "../../interfaces/user.interface";
import { getFishingProfileCollection } from "../../models/fishing-profile.model";
import { getUserCollection } from "../../models/user.model";
import {
  addToStacks,
  removeFromStacks,
} from "../PlayerService/inventory-stacks";
import {
  hasLegacyFishing,
  LEGACY_FISHING_PROJECTION,
  LEGACY_FISHING_UNSET,
  type LegacyFishingFields,
  mergeFishingProfiles,
  newFishingProfile,
} from "./fishing.profile";

/** Fishing bags kept as stacks in the profile. */
type FishingBag = "fish" | "enchantBooks";

export type EnchantBook = {
  id: string;
  kind: "luck" | "lure";
  level: 1 | 2 | 3;
  xpCost: number;
};

export type BookRecipe = {
  fromId: string;
  qty: number;
  toId: string;
  xpCost: number;
};

export type FishingProfileCollectionProvider = () => Collection<FishingProfile>;
export type LegacyUserCollectionProvider = () => Collection<User>;

/** Moves a player's fishing profile from one identity to another. */
export type FishingRekey = (
  groupWhatsappId: string,
  from: string,
  to: string,
) => Promise<void>;

const DUPLICATE_KEY = 11000;

/**
 * Fishing state of a player (`fishing_profiles`): rod, enchantments, anvil,
 * catches, books and XP. Profiles still stored on the user document are
 * moved here the first time the player is read.
 */
@Service()
export class FishingService {
  constructor(
    private readonly profiles: FishingProfileCollectionProvider = getFishingProfileCollection,
    private readonly users: LegacyUserCollectionProvider = getUserCollection,
  ) {}

  /** The player's fishing profile, created (or migrated) on first use. */
  async getProfile(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<FishingProfile> {
    const existing = await this.findOrMigrate(groupWhatsappId, whatsappId);
    if (existing) return existing;
    return this.insertProfile(newFishingProfile(groupWhatsappId, whatsappId));
  }

  /** Equips a fishing rod and clears its enchantments (new rod = fresh enchants). */
  async setFishingRod(
    groupWhatsappId: string,
    whatsappId: string,
    rodId: string,
  ): Promise<FishingProfile> {
    return this.setFishingRodWithEnchants(
      groupWhatsappId,
      whatsappId,
      rodId,
      DEFAULT_ROD_ENCHANTMENTS,
    );
  }

  /** Equips a rod and keeps the given enchantments (used by `/give`). */
  async setFishingRodWithEnchants(
    groupWhatsappId: string,
    whatsappId: string,
    rodId: string,
    enchants: RodEnchantments,
  ): Promise<FishingProfile> {
    await this.getProfile(groupWhatsappId, whatsappId);
    return this.update(groupWhatsappId, whatsappId, {
      $set: {
        rodId,
        rodEnchantments: {
          luckOfTheSea: enchants.luckOfTheSea,
          lure: enchants.lure,
        },
      },
    });
  }

  /** Marks the fishing anvil as owned (once). */
  async setHasAnvil(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<FishingProfile> {
    await this.getProfile(groupWhatsappId, whatsappId);
    return this.update(groupWhatsappId, whatsappId, {
      $set: { hasAnvil: true },
    });
  }

  /**
   * Applies a book: takes it and the XP, and sets the rod enchant to its level.
   * One atomic update, so nothing is spent unless everything still holds.
   * @returns Updated profile, or `null` if the book, the XP or the level fail.
   */
  async applyEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    book: EnchantBook,
  ): Promise<FishingProfile | null> {
    const profile = await this.getProfile(groupWhatsappId, whatsappId);
    const books = removeFromStacks(profile.enchantBooks, book.id, 1);
    if (!books) return null;

    const field =
      book.kind === "luck"
        ? "rodEnchantments.luckOfTheSea"
        : "rodEnchantments.lure";
    return this.updateIf(
      groupWhatsappId,
      whatsappId,
      {
        xp: { $gte: book.xpCost },
        [field]: { $lt: book.level },
        // Unchanged since it was read (another command may run in between).
        enchantBooks: profile.enchantBooks,
      },
      {
        $set: { enchantBooks: books, [field]: book.level },
        $inc: { xp: -book.xpCost },
      },
    );
  }

  /**
   * Turns `qty` copies of one book into one `toId` book, paying XP. Atomic.
   * @returns Updated profile, or `null` if the books or the XP are missing.
   */
  async combineEnchantBooks(
    groupWhatsappId: string,
    whatsappId: string,
    recipe: BookRecipe,
  ): Promise<FishingProfile | null> {
    const profile = await this.getProfile(groupWhatsappId, whatsappId);
    const left = removeFromStacks(
      profile.enchantBooks,
      recipe.fromId,
      recipe.qty,
    );
    if (!left) return null;

    return this.updateIf(
      groupWhatsappId,
      whatsappId,
      { xp: { $gte: recipe.xpCost }, enchantBooks: profile.enchantBooks },
      {
        $set: { enchantBooks: addToStacks(left, recipe.toId, 1) },
        $inc: { xp: -recipe.xpCost },
      },
    );
  }

  async addFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
    lootId: string,
    qty = 1,
  ): Promise<FishingProfile> {
    return this.addToBag("fish", groupWhatsappId, whatsappId, lootId, qty);
  }

  async addEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    bookId: string,
    qty = 1,
  ): Promise<FishingProfile> {
    return this.addToBag(
      "enchantBooks",
      groupWhatsappId,
      whatsappId,
      bookId,
      qty,
    );
  }

  /**
   * Removes `qty` of an enchant book.
   * @returns Updated profile, or `null` if the player does not have enough.
   */
  async removeEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    bookId: string,
    qty = 1,
  ): Promise<FishingProfile | null> {
    return this.removeFromBag(
      "enchantBooks",
      groupWhatsappId,
      whatsappId,
      bookId,
      qty,
    );
  }

  /**
   * Removes `qty` of a loot stack.
   * @returns Updated profile, or `null` if not enough qty.
   */
  async removeFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
    lootId: string,
    qty = 1,
  ): Promise<FishingProfile | null> {
    return this.removeFromBag("fish", groupWhatsappId, whatsappId, lootId, qty);
  }

  /** Adds fishing XP and returns the updated total. */
  async addFishingXp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
  ): Promise<{ gained: number; total: number; profile: FishingProfile }> {
    assertPositiveInteger(amount, "amount");
    await this.getProfile(groupWhatsappId, whatsappId);

    const profile = await this.update(groupWhatsappId, whatsappId, {
      $inc: { xp: amount },
    });
    return { gained: amount, total: profile.xp, profile };
  }

  /** Empties the fish bag and returns what was in it. */
  async clearFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<{ removed: PotionStack[]; profile: FishingProfile }> {
    const { fish } = await this.getProfile(groupWhatsappId, whatsappId);
    const profile = await this.update(groupWhatsappId, whatsappId, {
      $set: { fish: [] },
    });
    return { removed: [...fish], profile };
  }

  /**
   * Moves the profile of `from` to `to` (LID → phone JID). If both exist they
   * are merged into `to`. Runs before the user documents are merged, so
   * legacy fishing data on either user document is migrated first.
   */
  async rekeyProfile(
    groupWhatsappId: string,
    from: string,
    to: string,
  ): Promise<void> {
    const donor = await this.findOrMigrate(groupWhatsappId, from);
    if (!donor) return;

    const keep = await this.findOrMigrate(groupWhatsappId, to);
    if (!keep) {
      await this.profiles().updateOne(
        { _id: donor._id },
        { $set: { whatsappId: to } },
      );
      return;
    }

    await this.profiles().updateOne(
      { _id: keep._id },
      { $set: mergeFishingProfiles(keep, donor) },
    );
    await this.profiles().deleteOne({ _id: donor._id });
  }

  /**
   * The stored profile, or one migrated from the user document's legacy
   * fields. `null` when the player has neither.
   */
  private async findOrMigrate(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<FishingProfile | null> {
    const filter = { groupWhatsappId, whatsappId };
    const existing = await this.profiles().findOne(filter);
    if (existing) return existing;

    const legacy = (await this.users().findOne(filter, {
      projection: LEGACY_FISHING_PROJECTION,
    })) as LegacyFishingFields | null;
    if (!legacy) return null;

    const profile = await this.insertProfile(
      newFishingProfile(groupWhatsappId, whatsappId, legacy),
    );
    if (hasLegacyFishing(legacy)) {
      await this.users().updateOne(
        { _id: legacy._id },
        { $unset: LEGACY_FISHING_UNSET },
      );
    }
    return profile;
  }

  /** Inserts once; a concurrent insert of the same player returns theirs. */
  private async insertProfile(
    profile: FishingProfile,
  ): Promise<FishingProfile> {
    const filter = {
      groupWhatsappId: profile.groupWhatsappId,
      whatsappId: profile.whatsappId,
    };
    try {
      const stored = await this.profiles().findOneAndUpdate(
        filter,
        { $setOnInsert: profile },
        { upsert: true, returnDocument: "after" },
      );
      if (stored) return stored;
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== DUPLICATE_KEY)
        throw error;
    }

    const stored = await this.profiles().findOne(filter);
    if (!stored) {
      throw new Error(
        `Failed to create fishing profile for ${profile.whatsappId} in ${profile.groupWhatsappId}`,
      );
    }
    return stored;
  }

  private async update(
    groupWhatsappId: string,
    whatsappId: string,
    update: UpdateFilter<FishingProfile>,
  ): Promise<FishingProfile> {
    const profile = await this.updateIf(
      groupWhatsappId,
      whatsappId,
      {},
      update,
    );
    if (!profile) {
      throw new Error(
        `Fishing profile missing for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return profile;
  }

  private async updateIf(
    groupWhatsappId: string,
    whatsappId: string,
    condition: Filter<FishingProfile>,
    update: UpdateFilter<FishingProfile>,
  ): Promise<FishingProfile | null> {
    return this.profiles().findOneAndUpdate(
      { groupWhatsappId, whatsappId, ...condition },
      update,
      { returnDocument: "after" },
    );
  }

  private async addToBag(
    bag: FishingBag,
    groupWhatsappId: string,
    whatsappId: string,
    itemId: string,
    qty: number,
  ): Promise<FishingProfile> {
    assertPositiveInteger(qty, "qty");
    const profile = await this.getProfile(groupWhatsappId, whatsappId);
    return this.update(groupWhatsappId, whatsappId, {
      $set: { [bag]: addToStacks(profile[bag], itemId, qty) },
    });
  }

  private async removeFromBag(
    bag: FishingBag,
    groupWhatsappId: string,
    whatsappId: string,
    itemId: string,
    qty: number,
  ): Promise<FishingProfile | null> {
    assertPositiveInteger(qty, "qty");
    const profile = await this.getProfile(groupWhatsappId, whatsappId);
    const next = removeFromStacks(profile[bag], itemId, qty);
    if (!next) return null;

    return this.updateIf(
      groupWhatsappId,
      whatsappId,
      {},
      { $set: { [bag]: next } },
    );
  }
}

/** Production rekey step, used by the identity merge. */
export const rekeyFishingProfile: FishingRekey = (group, from, to) =>
  new FishingService().rekeyProfile(group, from, to);

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
}
