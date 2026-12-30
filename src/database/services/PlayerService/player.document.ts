import type { User, UserInventory } from "../../interfaces/user.interface";
import {
  DEFAULT_PLAYER_HP,
  DEFAULT_ROD_ENCHANTMENTS,
} from "../../interfaces/user.interface";

/** Stack bags inside `inventory` (the rod is a single slot, handled apart). */
const INVENTORY_BAGS = [
  "hand",
  "potions",
  "drugs",
  "fish",
  "enchantBooks",
] as const;

export function emptyInventory(): UserInventory {
  return {
    hand: [],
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
    ownedWeaponIds: [] as string[],
    ownedLuxuryIds: [] as string[],
    hasAnvil: false,
    rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
    fishingXp: 0,
  };
}

/**
 * `$set` patch that fills in the player fields a legacy document lacks.
 * Empty when the document is already complete.
 */
export function missingPlayerFields(user: User): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const inventory = user.inventory as Partial<UserInventory> | undefined;

  if (typeof user.hp !== "number") patch.hp = DEFAULT_PLAYER_HP;

  if (!inventory) {
    patch.inventory = emptyInventory();
  } else {
    for (const bag of INVENTORY_BAGS) {
      if (!Array.isArray(inventory[bag])) patch[`inventory.${bag}`] = [];
    }
    const rod = inventory.fishingRod;
    if (
      !("fishingRod" in inventory) ||
      (rod !== null && typeof rod !== "object")
    ) {
      patch["inventory.fishingRod"] = null;
    }
  }

  if (!Array.isArray(user.ownedWeaponIds)) patch.ownedWeaponIds = [];
  if (!Array.isArray(user.ownedLuxuryIds)) patch.ownedLuxuryIds = [];
  if (typeof user.hasAnvil !== "boolean") patch.hasAnvil = false;
  if (
    !user.rodEnchantments ||
    typeof user.rodEnchantments.luckOfTheSea !== "number" ||
    typeof user.rodEnchantments.lure !== "number"
  ) {
    patch.rodEnchantments = { ...DEFAULT_ROD_ENCHANTMENTS };
  }
  if (typeof user.fishingXp !== "number") patch.fishingXp = 0;

  return patch;
}
