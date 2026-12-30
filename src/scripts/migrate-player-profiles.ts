/**
 * One-off migration: player fields on `user` → `player_profiles`.
 *
 * The bot already migrates each player the first time it reads them; this
 * script does everyone at once, through the same code
 * (PlayerService.findPlayer), so the legacy fallback can be deleted later.
 * Users who never played get no profile: their default fields are only
 * removed. Idempotent: migrated users no longer match the filter.
 *
 *   bun run migrate:player-profiles            # apply
 *   bun run migrate:player-profiles --dry-run  # only count
 *
 * Needs DB_URI and DB_NAME, like the bot.
 */
import { initDatabase } from "../database/database.bootstrap";
import { getMongoClient } from "../database/mongo";
import { getUserCollection } from "../database/models/user.model";
import {
  LEGACY_PLAYER_PATHS,
  LEGACY_PLAYER_UNSET,
} from "../database/services/PlayerService/player.document";
import { PlayerService } from "../database/services/PlayerService/player.service";
import logger from "../shared/utils/logger/logger";

/** Users that still keep any player field on their own document. */
export const LEGACY_PLAYER_FILTER = {
  $or: LEGACY_PLAYER_PATHS.map((path) => ({ [path]: { $exists: true } })),
};

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  // Creates the unique player_profiles index before any profile is written.
  await initDatabase(logger);

  try {
    const users = getUserCollection();
    const pending = await users.countDocuments(LEGACY_PLAYER_FILTER);

    if (dryRun) {
      logger.info("[migrate] player profiles dry run", { pending });
      return;
    }

    const players = new PlayerService();
    const cursor = users.find(LEGACY_PLAYER_FILTER, {
      projection: { groupWhatsappId: 1, whatsappId: 1 },
    });
    let migrated = 0;
    let profiles = 0;
    for await (const { _id, groupWhatsappId, whatsappId } of cursor) {
      if (await players.findPlayer(groupWhatsappId, whatsappId)) profiles += 1;
      // If a profile already existed (a migration cut short between insert
      // and unset), the fields left on the user are a stale copy of it.
      await users.updateOne({ _id }, { $unset: LEGACY_PLAYER_UNSET });
      migrated += 1;
    }

    const left = await users.countDocuments(LEGACY_PLAYER_FILTER);
    logger.info("[migrate] player profiles done", {
      pending,
      migrated,
      profiles,
      left,
    });
  } finally {
    await getMongoClient().close();
  }
}

if (import.meta.main) {
  await main();
}
