import {
  DEFAULT_ROD_ENCHANTMENTS,
  type FishingProfile,
  type RodEnchantLevel,
} from "../../interfaces/fishing-profile.interface";
import { mergeStacks } from "../PlayerService/inventory-stacks";

/** A new, empty fishing profile. */
export function newFishingProfile(
  groupWhatsappId: string,
  whatsappId: string,
): FishingProfile {
  return {
    groupWhatsappId,
    whatsappId,
    rodId: null,
    rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
    hasAnvil: false,
    xp: 0,
    fish: [],
    enchantBooks: [],
  };
}

/**
 * Joins two profiles of the same person (LID and phone JID). Stacks add up;
 * the kept rod wins; XP, enchant levels and the anvil keep the best value.
 */
export function mergeFishingProfiles(
  keep: FishingProfile,
  donor: FishingProfile,
): Pick<
  FishingProfile,
  "rodId" | "rodEnchantments" | "hasAnvil" | "xp" | "fish" | "enchantBooks"
> {
  return {
    rodId: keep.rodId ?? donor.rodId ?? null,
    rodEnchantments: {
      luckOfTheSea: maxLevel(
        keep.rodEnchantments?.luckOfTheSea,
        donor.rodEnchantments?.luckOfTheSea,
      ),
      lure: maxLevel(keep.rodEnchantments?.lure, donor.rodEnchantments?.lure),
    },
    hasAnvil: Boolean(keep.hasAnvil || donor.hasAnvil),
    xp: Math.max(keep.xp ?? 0, donor.xp ?? 0),
    fish: mergeStacks(keep.fish, donor.fish),
    enchantBooks: mergeStacks(keep.enchantBooks, donor.enchantBooks),
  };
}

function maxLevel(
  a: RodEnchantLevel | undefined,
  b: RodEnchantLevel | undefined,
): RodEnchantLevel {
  return Math.max(a ?? 0, b ?? 0) as RodEnchantLevel;
}
