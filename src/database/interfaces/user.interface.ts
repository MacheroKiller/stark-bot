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

/** Inventory slots currently supported for players. */
export interface UserInventory {
  /** Items currently in the player's hand. */
  hand: InventoryItem[];
  /** Liquors / healing potions (not equipped in hand). */
  potions: PotionStack[];
  /** Timed-effect drugs (not equipped in hand). */
  drugs: PotionStack[];
}

export const DEFAULT_PLAYER_HP = 100;

export interface User {
  _id?: ObjectId;
  groupWhatsappId: string;
  whatsappId: string;
  isAdmin: boolean;
  totalMessagesSent: number;
  /** Current hit points. Defaults to {@link DEFAULT_PLAYER_HP}. */
  hp: number;
  /** Player inventory. Starts with an empty hand and potion bag. */
  inventory: UserInventory;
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
}
