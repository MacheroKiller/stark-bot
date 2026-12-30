import type { ObjectId } from "mongodb";

/** A stacked item in a bag (potions, drugs, fish, books). */
export interface PotionStack {
  id: string;
  qty: number;
}

/** Consumable bags of a player. Fishing bags live in `FishingProfile`. */
export interface PlayerInventory {
  /** Liquors / healing potions. */
  potions: PotionStack[];
  /** Timed-effect drugs. */
  drugs: PotionStack[];
}

export const DEFAULT_PLAYER_HP = 100;

/**
 * Combat and consumables of a player in a group (`player_profiles`), owned
 * by PlayerService. Membership and message counts stay on the user document.
 */
export interface PlayerProfile {
  _id?: ObjectId;
  groupWhatsappId: string;
  whatsappId: string;
  /** Current hit points. Defaults to {@link DEFAULT_PLAYER_HP}. */
  hp: number;
  /** When a knockout regen finishes (start of the next America/Bogota day). */
  hpRegenUntil?: Date | null;
  /** When the current regen segment started. */
  hpRegenFrom?: Date | null;
  /** HP at the start of the current regen segment. */
  hpRegenStartHp?: number | null;
  inventory: PlayerInventory;
  /**
   * Catalog id of the weapon in the player's hand; absent for none.
   * Name, tier and price come from the weapons catalog.
   */
  equippedWeaponId?: string;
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
