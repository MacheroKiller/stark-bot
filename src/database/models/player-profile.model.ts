import { Collections } from "../collections";
import type { PlayerProfile } from "../interfaces/player-profile.interface";
import { getDb } from "../mongo";

export function getPlayerProfileCollection() {
  return getDb().collection<PlayerProfile>(Collections.PLAYER_PROFILES);
}
