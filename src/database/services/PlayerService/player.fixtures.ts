import { mock } from "bun:test";
import type { Collection } from "mongodb";
import type { User } from "../../interfaces/user.interface";
import { PlayerService } from "./player.service";

/** A complete player document (without ids) for service tests. */
export const playerFields = {
  hp: 100,
  inventory: {
    potions: [],
    drugs: [],
    fish: [],
    enchantBooks: [],
    fishingRod: null,
  },
  equippedWeaponId: null as string | null,
  ownedWeaponIds: [] as string[],
  ownedLuxuryIds: [] as string[],
  hasAnvil: false,
  rodEnchantments: { luckOfTheSea: 0 as const, lure: 0 as const },
  fishingXp: 0,
};

/** A PlayerService over an in-memory fake of the user collection. */
export function fakePlayerStore() {
  const findOneAndUpdate = mock();
  const players = new PlayerService(
    () => ({ findOneAndUpdate }) as unknown as Collection<User>,
  );
  return { findOneAndUpdate, players };
}
