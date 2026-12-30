import type { ObjectId } from "mongodb";

/** Stacked consumable in the potion bag. */
export interface PotionStack {
  id: string;
  qty: number;
}

/** Consumable bags of a player. Fishing state lives in `FishingProfile`. */
export interface UserInventory {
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
  /** Player inventory. Starts with empty bags. */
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
}
