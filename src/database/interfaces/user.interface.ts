import type { ObjectId } from "mongodb";

/** Item held in a player's inventory slot. */
export interface InventoryItem {
  id: string;
  name: string;
}

/** Stacked consumable in the potion bag. */
export interface PotionStack {
  id: string;
  qty: number;
}

/** Enchant levels on the equipped fishing rod (0 = none). */
export type RodEnchantLevel = 0 | 1 | 2 | 3;

export interface RodEnchantments {
  luckOfTheSea: RodEnchantLevel;
  lure: RodEnchantLevel;
}

export const DEFAULT_ROD_ENCHANTMENTS: RodEnchantments = {
  luckOfTheSea: 0,
  lure: 0,
};

/** Inventory slots currently supported for players. */
export interface UserInventory {
  /** Liquors / healing potions (not equipped in hand). */
  potions: PotionStack[];
  /** Timed-effect drugs (not equipped in hand). */
  drugs: PotionStack[];
  /** Stacked fishing loot (Minecraft-style catches). */
  fish: PotionStack[];
  /** Enchanted books for `/anvil` (Luck of the Sea / Lure). */
  enchantBooks: PotionStack[];
  /** Equipped fishing rod (separate from attack hand). */
  fishingRod: InventoryItem | null;
}

export const DEFAULT_PLAYER_HP = 100;

export interface User {
  _id?: ObjectId;
  groupWhatsappId: string;
  whatsappId: string;
  isAdmin: boolean;
  totalMessagesSent: number;
  /** Set while the player is out of the group; their items are kept. */
  leftAt?: Date;
  /** Current hit points. Defaults to {@link DEFAULT_PLAYER_HP}. */
  hp: number;
  /** When a knockout regen finishes (start of the next America/Bogota day). */
  hpRegenUntil?: Date | null;
  /** When the current regen segment started. */
  hpRegenFrom?: Date | null;
  /** HP at the start of the current regen segment. */
  hpRegenStartHp?: number | null;
  /** Player inventory. Starts with empty bags and no rod. */
  inventory: UserInventory;
  /**
   * Catalog id of the weapon in the player's hand, or `null` for none.
   * Name, tier and price come from the weapons catalog.
   */
  equippedWeaponId: string | null;
  /**
   * Weapon ids unlocked via progressive shop purchases (catalog order).
   * Empty means the player may only buy the first catalog weapon.
   */
  ownedWeaponIds: string[];
  /**
   * Luxury ids bought once each. Not stolen by /attack.
   * Several ids may share a category; the same id cannot repeat.
   */
  ownedLuxuryIds: string[];
  /** True after buying the fishing anvil once. */
  hasAnvil: boolean;
  /** Enchantments on the currently equipped fishing rod. */
  rodEnchantments: RodEnchantments;
  /** Experience gained from fishing. */
  fishingXp: number;
}
