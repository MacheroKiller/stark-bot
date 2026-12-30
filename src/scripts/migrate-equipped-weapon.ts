/**
 * One-off migration: `inventory.hand` → `equippedWeaponId`.
 *
 * The bot already migrates each player lazily the next time it reads them;
 * this script migrates everyone at once, so the legacy fallback can be
 * deleted later. Idempotent: documents already migrated are not matched.
 *
 *   bun run migrate:equipped-weapon            # apply
 *   bun run migrate:equipped-weapon --dry-run  # only count
 *
 * Needs DB_URI and DB_NAME, like the bot.
 */
import { getMongoClient } from "../database/mongo";
import { getUserCollection } from "../database/models/user.model";
import logger from "../shared/utils/logger/logger";

/** Documents that still use the legacy hand or never got the new field. */
export const LEGACY_HAND_FILTER = {
  $or: [
    { "inventory.hand": { $exists: true } },
    { equippedWeaponId: { $exists: false } },
  ],
};

/** Keeps an existing equippedWeaponId, else takes the first hand item's id. */
export const LEGACY_HAND_PIPELINE = [
  {
    $set: {
      equippedWeaponId: {
        $ifNull: [
          "$equippedWeaponId",
          { $ifNull: [{ $arrayElemAt: ["$inventory.hand.id", 0] }, null] },
        ],
      },
    },
  },
  { $unset: "inventory.hand" },
];

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  await getMongoClient().connect();

  try {
    const users = getUserCollection();
    const pending = await users.countDocuments(LEGACY_HAND_FILTER);

    if (dryRun) {
      logger.info("[migrate] equippedWeaponId dry run", { pending });
      return;
    }

    const result = await users.updateMany(
      LEGACY_HAND_FILTER,
      LEGACY_HAND_PIPELINE,
    );
    logger.info("[migrate] equippedWeaponId done", {
      pending,
      modified: result.modifiedCount,
    });
  } finally {
    await getMongoClient().close();
  }
}

if (import.meta.main) {
  await main();
}
