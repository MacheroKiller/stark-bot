/**
 * One-off migration: fishing fields on `user` → `fishing_profiles`.
 *
 * The bot already migrates each player the first time it reads their
 * fishing data; this script does everyone at once, through the same code
 * (FishingService.getProfile), so the legacy fallback can be deleted later.
 * Idempotent: migrated users no longer match the filter.
 *
 *   bun run migrate:fishing-profiles            # apply
 *   bun run migrate:fishing-profiles --dry-run  # only count
 *
 * Needs DB_URI and DB_NAME, like the bot.
 */
import { initDatabase } from "../database/database.bootstrap";
import { getMongoClient } from "../database/mongo";
import { getUserCollection } from "../database/models/user.model";
import {
  LEGACY_FISHING_PATHS,
  LEGACY_FISHING_UNSET,
} from "../database/services/FishingService/fishing.profile";
import { FishingService } from "../database/services/FishingService/fishing.service";
import logger from "../shared/utils/logger/logger";

/** Users that still keep any fishing field on their own document. */
export const LEGACY_FISHING_FILTER = {
  $or: LEGACY_FISHING_PATHS.map((path) => ({ [path]: { $exists: true } })),
};

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  // Creates the unique fishing_profiles index before any profile is written.
  await initDatabase(logger);

  try {
    const users = getUserCollection();
    const pending = await users.countDocuments(LEGACY_FISHING_FILTER);

    if (dryRun) {
      logger.info("[migrate] fishing profiles dry run", { pending });
      return;
    }

    const fishing = new FishingService();
    const cursor = users.find(LEGACY_FISHING_FILTER, {
      projection: { groupWhatsappId: 1, whatsappId: 1 },
    });
    let migrated = 0;
    for await (const { _id, groupWhatsappId, whatsappId } of cursor) {
      await fishing.getProfile(groupWhatsappId, whatsappId);
      // If a profile already existed (a migration cut short between insert
      // and unset), the fields left on the user are a stale copy of it.
      await users.updateOne({ _id }, { $unset: LEGACY_FISHING_UNSET });
      migrated += 1;
    }

    const left = await users.countDocuments(LEGACY_FISHING_FILTER);
    logger.info("[migrate] fishing profiles done", { pending, migrated, left });
  } finally {
    await getMongoClient().close();
  }
}

if (import.meta.main) {
  await main();
}
