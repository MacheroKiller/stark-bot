import { Service } from "../../../framework/container";
import type {
  InventoryItem,
  PotionStack,
  RodEnchantments,
  User,
} from "../../interfaces/user.interface";
import { DEFAULT_ROD_ENCHANTMENTS } from "../../interfaces/user.interface";
import {
  addToStacks,
  removeFromStacks,
} from "../PlayerService/inventory-stacks";
import { PlayerService } from "../PlayerService/player.service";

/** Fishing bags kept as stacks inside the inventory. */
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

/** Fishing state of a player: rod, enchantments, anvil, catches and XP. */
@Service(PlayerService)
export class FishingService {
  constructor(private readonly players: PlayerService = new PlayerService()) {}

  /** Equips a fishing rod and clears rod enchantments (new rod = fresh enchants). */
  async setFishingRod(
    groupWhatsappId: string,
    whatsappId: string,
    item: InventoryItem,
  ): Promise<User> {
    return this.setFishingRodWithEnchants(
      groupWhatsappId,
      whatsappId,
      item,
      DEFAULT_ROD_ENCHANTMENTS,
      "setFishingRod",
    );
  }

  /** Equips a rod and keeps the given enchantments (used by `/give`). */
  async setFishingRodWithEnchants(
    groupWhatsappId: string,
    whatsappId: string,
    item: InventoryItem,
    enchants: RodEnchantments,
    action = "setFishingRodWithEnchants",
  ): Promise<User> {
    await this.players.findOrCreatePlayer(groupWhatsappId, whatsappId);

    return this.players.update(
      groupWhatsappId,
      whatsappId,
      {
        $set: {
          "inventory.fishingRod": item,
          rodEnchantments: {
            luckOfTheSea: enchants.luckOfTheSea,
            lure: enchants.lure,
          },
        },
      },
      action,
    );
  }

  /** Marks the fishing anvil as owned (once). */
  async setHasAnvil(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<User> {
    await this.players.findOrCreatePlayer(groupWhatsappId, whatsappId);

    return this.players.update(
      groupWhatsappId,
      whatsappId,
      { $set: { hasAnvil: true } },
      "setHasAnvil",
    );
  }

  /**
   * Applies a book: takes it and the XP, and sets the rod enchant to its level.
   * One atomic update, so nothing is spent unless everything still holds.
   * @returns Updated user, or `null` if the book, the XP or the level fail.
   */
  async applyEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    book: EnchantBook,
  ): Promise<User | null> {
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const owned = player.inventory.enchantBooks ?? [];
    const books = removeFromStacks(owned, book.id, 1);
    if (!books) return null;

    const field =
      book.kind === "luck"
        ? "rodEnchantments.luckOfTheSea"
        : "rodEnchantments.lure";
    return this.players.updateIf(
      groupWhatsappId,
      whatsappId,
      {
        fishingXp: { $gte: book.xpCost },
        [field]: { $lt: book.level },
        // Unchanged since it was read (another command may run in between).
        "inventory.enchantBooks": owned,
      },
      {
        $set: { "inventory.enchantBooks": books, [field]: book.level },
        $inc: { fishingXp: -book.xpCost },
      },
    );
  }

  /**
   * Turns `qty` copies of one book into one `toId` book, paying XP. Atomic.
   * @returns Updated user, or `null` if the books or the XP are missing.
   */
  async combineEnchantBooks(
    groupWhatsappId: string,
    whatsappId: string,
    recipe: BookRecipe,
  ): Promise<User | null> {
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const owned = player.inventory.enchantBooks ?? [];
    const left = removeFromStacks(owned, recipe.fromId, recipe.qty);
    if (!left) return null;

    return this.players.updateIf(
      groupWhatsappId,
      whatsappId,
      {
        fishingXp: { $gte: recipe.xpCost },
        "inventory.enchantBooks": owned,
      },
      {
        $set: { "inventory.enchantBooks": addToStacks(left, recipe.toId, 1) },
        $inc: { fishingXp: -recipe.xpCost },
      },
    );
  }

  async addFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
    lootId: string,
    qty = 1,
  ): Promise<User> {
    return this.addToBag("fish", groupWhatsappId, whatsappId, lootId, qty);
  }

  async addEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    bookId: string,
    qty = 1,
  ): Promise<User> {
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
   * @returns Updated user, or `null` if the player does not have enough.
   */
  async removeEnchantBook(
    groupWhatsappId: string,
    whatsappId: string,
    bookId: string,
    qty = 1,
  ): Promise<User | null> {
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
   * @returns Updated user, or `null` if not enough qty.
   */
  async removeFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
    lootId: string,
    qty = 1,
  ): Promise<User | null> {
    return this.removeFromBag("fish", groupWhatsappId, whatsappId, lootId, qty);
  }

  /** Adds fishing XP and returns the updated total. */
  async addFishingXp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
  ): Promise<{ gained: number; total: number; user: User }> {
    assertPositiveInteger(amount, "amount");
    await this.players.findOrCreatePlayer(groupWhatsappId, whatsappId);

    const user = await this.players.update(
      groupWhatsappId,
      whatsappId,
      { $inc: { fishingXp: amount } },
      "addFishingXp",
    );
    return { gained: amount, total: user.fishingXp ?? amount, user };
  }

  /** Empties the fish bag and returns what was in it. */
  async clearFishLoot(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<{ removed: PotionStack[]; user: User }> {
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const removed = [...(player.inventory.fish ?? [])];

    const user = await this.players.update(
      groupWhatsappId,
      whatsappId,
      { $set: { "inventory.fish": [] } },
      "clearFishLoot",
    );
    return { removed, user };
  }

  private async addToBag(
    bag: FishingBag,
    groupWhatsappId: string,
    whatsappId: string,
    itemId: string,
    qty: number,
  ): Promise<User> {
    assertPositiveInteger(qty, "qty");
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const stacks = addToStacks(player.inventory[bag] ?? [], itemId, qty);

    return this.players.update(
      groupWhatsappId,
      whatsappId,
      { $set: { [`inventory.${bag}`]: stacks } },
      `add to ${bag}`,
    );
  }

  private async removeFromBag(
    bag: FishingBag,
    groupWhatsappId: string,
    whatsappId: string,
    itemId: string,
    qty: number,
  ): Promise<User | null> {
    assertPositiveInteger(qty, "qty");
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const next = removeFromStacks(player.inventory[bag] ?? [], itemId, qty);
    if (!next) return null;

    return this.players.updateIf(
      groupWhatsappId,
      whatsappId,
      {},
      { $set: { [`inventory.${bag}`]: next } },
    );
  }
}

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
}
