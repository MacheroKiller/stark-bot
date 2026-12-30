import { Collections } from "../collections";
import type { FishingProfile } from "../interfaces/fishing-profile.interface";
import { getDb } from "../mongo";

export function getFishingProfileCollection() {
  return getDb().collection<FishingProfile>(Collections.FISHING_PROFILES);
}
