import type { ObjectId } from "mongodb";
import type {
  FishingProfile,
  RodEnchantLevel,
} from "../../interfaces/fishing-profile.interface";
import type { PotionStack } from "../../interfaces/user.interface";
import { addToStacks } from "../PlayerService/inventory-stacks";

/**
 * Fishing fields that lived on the user document before `fishing_profiles`.
 * Profiles are created from them the first time a player is read.
 */
export type LegacyFishingFields = {
  _id?: ObjectId;
  inventory?: { fish?: unknown; enchantBooks?: unknown; fishingRod?: unknown };
  rodEnchantments?: unknown;
  hasAnvil?: unknown;
  fishingXp?: unknown;
};

export const LEGACY_FISHING_PATHS = [
  "inventory.fish",
  "inventory.enchantBooks",
  "inventory.fishingRod",
  "rodEnchantments",
  "hasAnvil",
  "fishingXp",
] as const;

export const LEGACY_FISHING_PROJECTION = Object.fromEntries(
  LEGACY_FISHING_PATHS.map((path) => [path, 1]),
);

export const LEGACY_FISHING_UNSET = Object.fromEntries(
  LEGACY_FISHING_PATHS.map((path) => [path, ""]),
) as Record<(typeof LEGACY_FISHING_PATHS)[number], "">;

/** True if the user document still carries any legacy fishing field. */
export function hasLegacyFishing(user: LegacyFishingFields): boolean {
  const inventory = user.inventory ?? {};
  return (
    "fish" in inventory ||
    "enchantBooks" in inventory ||
    "fishingRod" in inventory ||
    "rodEnchantments" in user ||
    "hasAnvil" in user ||
    "fishingXp" in user
  );
}

/** A new profile, carrying over whatever legacy fishing data is valid. */
export function newFishingProfile(
  groupWhatsappId: string,
  whatsappId: string,
  legacy: LegacyFishingFields = {},
): FishingProfile {
  const rod = legacy.inventory?.fishingRod as { id?: unknown } | null;
  const enchants = (legacy.rodEnchantments ?? {}) as Record<string, unknown>;

  return {
    groupWhatsappId,
    whatsappId,
    rodId: typeof rod?.id === "string" ? rod.id : null,
    rodEnchantments: {
      luckOfTheSea: enchantLevel(enchants.luckOfTheSea),
      lure: enchantLevel(enchants.lure),
    },
    hasAnvil: legacy.hasAnvil === true,
    xp: nonNegativeInteger(legacy.fishingXp),
    fish: validStacks(legacy.inventory?.fish),
    enchantBooks: validStacks(legacy.inventory?.enchantBooks),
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

function mergeStacks(
  a: readonly PotionStack[] | undefined,
  b: readonly PotionStack[] | undefined,
): PotionStack[] {
  let out = [...(a ?? [])];
  for (const stack of b ?? []) out = addToStacks(out, stack.id, stack.qty);
  return out;
}

function maxLevel(
  a: RodEnchantLevel | undefined,
  b: RodEnchantLevel | undefined,
): RodEnchantLevel {
  return Math.max(a ?? 0, b ?? 0) as RodEnchantLevel;
}

function enchantLevel(value: unknown): RodEnchantLevel {
  const level = nonNegativeInteger(value);
  return Math.min(level, 3) as RodEnchantLevel;
}

function nonNegativeInteger(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : 0;
}

function validStacks(value: unknown): PotionStack[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (stack): stack is PotionStack =>
      typeof stack?.id === "string" &&
      Number.isInteger(stack?.qty) &&
      stack.qty > 0,
  );
}
