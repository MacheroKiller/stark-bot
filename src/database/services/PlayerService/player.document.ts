import type { UpdateFilter } from "mongodb";
import type { User, UserInventory } from "../../interfaces/user.interface";
import { DEFAULT_PLAYER_HP } from "../../interfaces/user.interface";

/** Stack bags inside `inventory`. */
const INVENTORY_BAGS = ["potions", "drugs"] as const;

export function emptyInventory(): UserInventory {
  return {
    potions: [],
    drugs: [],
  };
}

/** Fields every new user document starts with (`$setOnInsert`). */
export function playerInsertDefaults(
  whatsappId: string,
  groupWhatsappId: string,
) {
  return {
    whatsappId,
    groupWhatsappId,
    isAdmin: false,
    hp: DEFAULT_PLAYER_HP,
    inventory: emptyInventory(),
    equippedWeaponId: null,
    ownedWeaponIds: [] as string[],
    ownedLuxuryIds: [] as string[],
  };
}

/**
 * Update that fills in the player fields a legacy document lacks.
 * `null` when the document is already up to date. Fishing fields are not
 * touched: FishingService moves them to `fishing_profiles`.
 */
export function playerBackfill(user: User): UpdateFilter<User> | null {
  const set: Record<string, unknown> = {};
  const inventory = user.inventory as Partial<UserInventory> | undefined;

  if (typeof user.hp !== "number") set.hp = DEFAULT_PLAYER_HP;

  if (!inventory) {
    set.inventory = emptyInventory();
  } else {
    for (const bag of INVENTORY_BAGS) {
      if (!Array.isArray(inventory[bag])) set[`inventory.${bag}`] = [];
    }
  }

  if (user.equippedWeaponId === undefined) {
    set.equippedWeaponId = null;
  }
  if (!Array.isArray(user.ownedWeaponIds)) set.ownedWeaponIds = [];
  if (!Array.isArray(user.ownedLuxuryIds)) set.ownedLuxuryIds = [];

  return Object.keys(set).length > 0 ? { $set: set } : null;
}
