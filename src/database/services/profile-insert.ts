import { MongoServerError } from "mongodb";
import type {
  Collection,
  Document,
  Filter,
  OptionalUnlessRequiredId,
} from "mongodb";

const DUPLICATE_KEY = 11000;

/**
 * Inserts a per-player profile once, keyed by group and player (a unique
 * index backs it). If another request created it first, returns theirs.
 */
export async function insertProfileOnce<
  T extends Document & { groupWhatsappId: string; whatsappId: string },
>(collection: Collection<T>, profile: T, label: string): Promise<T> {
  const filter = {
    groupWhatsappId: profile.groupWhatsappId,
    whatsappId: profile.whatsappId,
  } as Filter<T>;
  try {
    const stored = await collection.findOneAndUpdate(
      filter,
      { $setOnInsert: profile as OptionalUnlessRequiredId<T> as Partial<T> },
      { upsert: true, returnDocument: "after" },
    );
    if (stored) return stored as T;
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== DUPLICATE_KEY) {
      throw error;
    }
  }

  const stored = await collection.findOne(filter);
  if (!stored) {
    throw new Error(
      `Failed to create ${label} for ${profile.whatsappId} in ${profile.groupWhatsappId}`,
    );
  }
  return stored as T;
}
