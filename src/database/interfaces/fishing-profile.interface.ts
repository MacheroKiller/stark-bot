import type { ObjectId } from "mongodb";
import type { PotionStack } from "./player-profile.interface";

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

/**
 * Fishing state of a player in a group (`fishing_profiles`, unique per
 * group + user). Rod and loot names come from the fishing catalogs.
 */
export interface FishingProfile {
  _id?: ObjectId;
  groupWhatsappId: string;
  whatsappId: string;
  /** Catalog id of the equipped rod, or `null` for none. */
  rodId: string | null;
  /** Enchantments on the equipped rod; a new rod starts without them. */
  rodEnchantments: RodEnchantments;
  /** True after buying the anvil once. */
  hasAnvil: boolean;
  /** Experience gained from fishing, spent at the anvil. */
  xp: number;
  /** Stacked catches (fish, junk and sellable treasure). */
  fish: PotionStack[];
  /** Enchanted books for `/anvil` (Luck of the Sea / Lure). */
  enchantBooks: PotionStack[];
}
