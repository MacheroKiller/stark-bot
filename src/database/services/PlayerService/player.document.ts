import type { UpdateFilter } from "mongodb";
import type { User, UserInventory } from "../../interfaces/user.interface";
import {
  DEFAULT_PLAYER_HP,
  DEFAULT_ROD_ENCHANTMENTS,
} from "../../interfaces/user.interface";

/** Stack bags inside `inventory` (the rod is a single slot, handled apart). */
const INVENTORY_BAGS = ["potions", "drugs", "fish", "enchantBooks"] as const;

export function emptyInventory(): UserInventory {
  return {
    potions: [],
    drugs: [],
    fish: [],
    enchantBooks: [],
    fishingRod: null,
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
    hasAnvil: false,
    rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
    fishingXp: 0,
  };
}

/**
 * Update that fills in the player fields a legacy document lacks.
 * `null` when the document is already up to date.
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
    const rod = inventory.fishingRod;
    if (
      !("fishingRod" in inventory) ||
      (rod !== null && typeof rod !== "object")
    ) {
      set["inventory.fishingRod"] = null;
    }
  }

  if (user.equippedWeaponId === undefined) {
    set.equippedWeaponId = null;
  }
  if (!Array.isArray(user.ownedWeaponIds)) set.ownedWeaponIds = [];
  if (!Array.isArray(user.ownedLuxuryIds)) set.ownedLuxuryIds = [];
  if (typeof user.hasAnvil !== "boolean") set.hasAnvil = false;
  if (
    !user.rodEnchantments ||
    typeof user.rodEnchantments.luckOfTheSea !== "number" ||
    typeof user.rodEnchantments.lure !== "number"
  ) {
    set.rodEnchantments = { ...DEFAULT_ROD_ENCHANTMENTS };
  }
  if (typeof user.fishingXp !== "number") set.fishingXp = 0;

  return Object.keys(set).length > 0 ? { $set: set } : null;
}
