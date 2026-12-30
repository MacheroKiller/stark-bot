import { mock } from "bun:test";
import type { Collection } from "mongodb";
import type { PlayerProfile } from "../../interfaces/player-profile.interface";
import type { User } from "../../interfaces/user.interface";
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
 * A PlayerService over in-memory fakes. `findOne` answers profile reads and
 * `findOneAndUpdate` creates and writes; `users` holds legacy user docs.
 */
export function fakePlayerStore() {
  const findOne = mock();
  const findOneAndUpdate = mock();
  const updateOne = mock();
  const deleteOne = mock();
  const users = { findOne: mock(), updateOne: mock() };
  const players = new PlayerService(
    () =>
      ({
        findOne,
        findOneAndUpdate,
        updateOne,
        deleteOne,
      }) as unknown as Collection<PlayerProfile>,
    () => users as unknown as Collection<User>,
  );
  return { findOne, findOneAndUpdate, updateOne, deleteOne, users, players };
}
