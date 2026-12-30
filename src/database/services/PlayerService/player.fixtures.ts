import { mock } from "bun:test";
import type { Collection } from "mongodb";
import type { PlayerProfile } from "../../interfaces/player-profile.interface";
import { PlayerService } from "./player.service";

/** A complete player profile (without ids) for service tests. */
export const playerFields = {
  hp: 100,
  inventory: {
    potions: [],
    drugs: [],
  },
  ownedWeaponIds: [] as string[],
  ownedLuxuryIds: [] as string[],
};

/**
 * A PlayerService over an in-memory fake collection. `findOne` answers
 * reads and `findOneAndUpdate` creates and writes.
 */
export function fakePlayerStore() {
  const findOne = mock();
  const findOneAndUpdate = mock();
  const updateOne = mock();
  const deleteOne = mock();
  const players = new PlayerService(
    () =>
      ({
        findOne,
        findOneAndUpdate,
        updateOne,
        deleteOne,
      }) as unknown as Collection<PlayerProfile>,
  );
  return { findOne, findOneAndUpdate, updateOne, deleteOne, players };
}
