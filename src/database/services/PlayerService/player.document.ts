import {
  DEFAULT_PLAYER_HP,
  type PlayerInventory,
  type PlayerProfile,
} from "../../interfaces/player-profile.interface";
import { mergeStacks } from "./inventory-stacks";

export function emptyInventory(): PlayerInventory {
  return { potions: [], drugs: [] };
}

/** A new profile: full HP, empty bags, no weapons or luxuries. */
export function newPlayerProfile(
  groupWhatsappId: string,
  whatsappId: string,
): PlayerProfile {
  return {
    groupWhatsappId,
    whatsappId,
    hp: DEFAULT_PLAYER_HP,
    inventory: emptyInventory(),
    ownedWeaponIds: [],
    ownedLuxuryIds: [],
  };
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
