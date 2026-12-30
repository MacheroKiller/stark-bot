import type { ObjectId } from "mongodb";
import {
  DEFAULT_PLAYER_HP,
  type PlayerInventory,
  type PlayerProfile,
} from "../../interfaces/player-profile.interface";
import { mergeStacks, validStacks } from "./inventory-stacks";

export function emptyInventory(): PlayerInventory {
  return { potions: [], drugs: [] };
}

/**
 * Player fields that lived on the user document before `player_profiles`.
 * Profiles are created from them the first time a player is read.
 */
export type LegacyPlayerFields = {
  _id?: ObjectId;
  hp?: unknown;
  hpRegenUntil?: unknown;
  hpRegenFrom?: unknown;
  hpRegenStartHp?: unknown;
  inventory?: { potions?: unknown; drugs?: unknown };
  equippedWeaponId?: unknown;
  ownedWeaponIds?: unknown;
  ownedLuxuryIds?: unknown;
};

export const LEGACY_PLAYER_PATHS = [
  "hp",
  "hpRegenUntil",
  "hpRegenFrom",
  "hpRegenStartHp",
  "inventory",
  "equippedWeaponId",
  "ownedWeaponIds",
  "ownedLuxuryIds",
] as const;

export const LEGACY_PLAYER_PROJECTION = Object.fromEntries(
  LEGACY_PLAYER_PATHS.map((path) => [path, 1]),
);

export const LEGACY_PLAYER_UNSET = Object.fromEntries(
  LEGACY_PLAYER_PATHS.map((path) => [path, ""]),
) as Record<(typeof LEGACY_PLAYER_PATHS)[number], "">;

/** True if the user document still carries any legacy player field. */
export function hasLegacyPlayer(user: LegacyPlayerFields): boolean {
  return LEGACY_PLAYER_PATHS.some((path) => path in user);
}

/** A new profile, carrying over whatever legacy player data is valid. */
export function newPlayerProfile(
  groupWhatsappId: string,
  whatsappId: string,
  legacy: LegacyPlayerFields = {},
): PlayerProfile {
  const profile: PlayerProfile = {
    groupWhatsappId,
    whatsappId,
    hp: validHp(legacy.hp) ?? DEFAULT_PLAYER_HP,
    inventory: {
      potions: validStacks(legacy.inventory?.potions),
      drugs: validStacks(legacy.inventory?.drugs),
    },
    ownedWeaponIds: validIds(legacy.ownedWeaponIds),
    ownedLuxuryIds: validIds(legacy.ownedLuxuryIds),
  };

  if (typeof legacy.equippedWeaponId === "string" && legacy.equippedWeaponId) {
    profile.equippedWeaponId = legacy.equippedWeaponId;
  }
  if (legacy.hpRegenUntil instanceof Date) {
    profile.hpRegenUntil = legacy.hpRegenUntil;
    if (legacy.hpRegenFrom instanceof Date) {
      profile.hpRegenFrom = legacy.hpRegenFrom;
    }
    const startHp = validHp(legacy.hpRegenStartHp);
    if (startHp !== null) profile.hpRegenStartHp = startHp;
  }
  return profile;
}

/**
 * True for a profile nobody has played with yet (full HP, empty bags, no
 * weapons or luxuries). Such legacy data needs no profile of its own.
 */
export function isUntouchedProfile(profile: PlayerProfile): boolean {
  return (
    profile.hp === DEFAULT_PLAYER_HP &&
    !profile.hpRegenUntil &&
    profile.inventory.potions.length === 0 &&
    profile.inventory.drugs.length === 0 &&
    !profile.equippedWeaponId &&
    profile.ownedWeaponIds.length === 0 &&
    profile.ownedLuxuryIds.length === 0
  );
}

/** Fields a merge writes; `equippedWeaponId` is absent when neither has one. */
export type MergedPlayerFields = Omit<
  PlayerProfile,
  "_id" | "groupWhatsappId" | "whatsappId"
>;

/**
 * Joins two profiles of the same person (LID and phone JID). Bags add up,
 * weapon and luxury ids are united, the kept weapon wins, and HP (with its
 * regeneration) comes from whichever profile has more.
 */
export function mergePlayerProfiles(
  keep: PlayerProfile,
  donor: PlayerProfile,
): MergedPlayerFields {
  const healthier = (donor.hp ?? 0) > (keep.hp ?? 0) ? donor : keep;
  const merged: MergedPlayerFields = {
    hp: healthier.hp,
    inventory: {
      potions: mergeStacks(keep.inventory?.potions, donor.inventory?.potions),
      drugs: mergeStacks(keep.inventory?.drugs, donor.inventory?.drugs),
    },
    ownedWeaponIds: union(keep.ownedWeaponIds, donor.ownedWeaponIds),
    ownedLuxuryIds: union(keep.ownedLuxuryIds, donor.ownedLuxuryIds),
  };

  const weapon = keep.equippedWeaponId ?? donor.equippedWeaponId;
  if (weapon) merged.equippedWeaponId = weapon;
  if (healthier.hpRegenUntil) {
    merged.hpRegenUntil = healthier.hpRegenUntil;
    merged.hpRegenFrom = healthier.hpRegenFrom ?? null;
    merged.hpRegenStartHp = healthier.hpRegenStartHp ?? null;
  }
  return merged;
}

function union(a: readonly string[] = [], b: readonly string[] = []) {
  return [...new Set([...a, ...b])];
}

function validHp(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(Math.max(value, 0), DEFAULT_PLAYER_HP);
}

function validIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter((id): id is string => typeof id === "string" && !!id),
    ),
  ];
}
