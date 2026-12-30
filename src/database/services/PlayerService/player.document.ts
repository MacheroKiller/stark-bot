import type { UpdateFilter } from "mongodb";
import type { User, UserInventory } from "../../interfaces/user.interface";
import {
  DEFAULT_PLAYER_HP,
  DEFAULT_ROD_ENCHANTMENTS,
} from "../../interfaces/user.interface";

/** Stack bags inside `inventory` (the rod is a single slot, handled apart). */
const INVENTORY_BAGS = ["potions", "drugs", "fish", "enchantBooks"] as const;

/**
 * Before `equippedWeaponId`, the weapon was stored as `inventory.hand`:
 * a one-item array of `{ id, name }`. Documents not yet backfilled keep it.
 */
type LegacyHand = { inventory?: { hand?: { id?: unknown }[] } };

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
 * The equipped weapon id, also for documents that still have the legacy
 * `inventory.hand` (e.g. raw reads that skip the backfill, like rekeys).
 */
export function equippedWeaponIdOf(user: User): string | null {
  if (typeof user.equippedWeaponId === "string") return user.equippedWeaponId;
  if (user.equippedWeaponId === null) return null;

  const legacyId = (user as unknown as LegacyHand).inventory?.hand?.[0]?.id;
  return typeof legacyId === "string" ? legacyId : null;
}

/**
 * Update that fills in the player fields a legacy document lacks and drops
 * retired ones. `null` when the document is already up to date.
 */
export function playerBackfill(user: User): UpdateFilter<User> | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};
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
    if ("hand" in inventory) unset["inventory.hand"] = "";
  }

  if (user.equippedWeaponId === undefined) {
    set.equippedWeaponId = equippedWeaponIdOf(user);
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

  const update: UpdateFilter<User> = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (Object.keys(unset).length > 0) update.$unset = unset;
  return Object.keys(update).length > 0 ? update : null;
}
