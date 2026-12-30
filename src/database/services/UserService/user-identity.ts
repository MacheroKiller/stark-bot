import type { User } from "../../interfaces/user.interface";
import { getFishingProfileCollection } from "../../models/fishing-profile.model";
import { getGroupCollection } from "../../models/group.model";
import { getPlayerProfileCollection } from "../../models/player-profile.model";
import { getUserCollection } from "../../models/user.model";
import { getWalletCollection } from "../../models/wallet.model";
import { rekeyFishingProfile } from "../FishingService/fishing.service";
import { rekeyPlayerProfile } from "../PlayerService/player.service";
import { normalizeUserJid } from "../../../shared/utils/jid/jid";
import logger from "../../../shared/utils/logger/logger";

/** Moves a wallet; production passes the one that respects active races. */
export type WalletRekey = (
  groupWhatsappId: string,
  from: string,
  to: string,
) => Promise<void>;

/** Moves one per-player profile collection from one identity to another. */
export type ProfileRekey = (
  groupWhatsappId: string,
  from: string,
  to: string,
) => Promise<void>;

/** Player and fishing profiles, each merged by its own service. */
const PROFILE_REKEYS: readonly ProfileRekey[] = [
  rekeyPlayerProfile,
  rekeyFishingProfile,
];

/**
 * Moves a player's persisted identity from `fromJid` → `toJid` inside a group
 * (player and fishing profiles, user doc, wallet, mute/mimic lists). Used when Baileys
 * starts sending the phone JID after previously using a LID (or the reverse).
 */
export async function rekeyWhatsappIdentity(
  groupWhatsappId: string,
  fromJid: string,
  toJid: string,
  walletRekey: WalletRekey = rekeyWallet,
  profileRekeys: readonly ProfileRekey[] = PROFILE_REKEYS,
): Promise<void> {
  const from = normalizeUserJid(fromJid);
  const to = normalizeUserJid(toJid);
  if (!from || !to || from === to) return;

  // One at a time per person: two overlapping merges would both read the old
  // wallet/inventory and add it twice.
  const key = `${groupWhatsappId}|${to}`;
  const previous = inFlight.get(key) ?? Promise.resolve();
  const run = previous
    .catch(() => {})
    .then(() =>
      rekeyLocked(groupWhatsappId, from, to, walletRekey, profileRekeys),
    );
  inFlight.set(key, run);
  try {
    await run;
  } finally {
    if (inFlight.get(key) === run) inFlight.delete(key);
  }
}

const inFlight = new Map<string, Promise<void>>();

/** Rekeys every member that still has something stored under their LID. */
export async function mergeGroupIdentities(
  groupWhatsappId: string,
  pairs: readonly { lid: string; phone: string }[],
  walletRekey: WalletRekey,
  profileRekeys: readonly ProfileRekey[] = PROFILE_REKEYS,
): Promise<void> {
  if (pairs.length === 0) return;
  const filter = {
    groupWhatsappId,
    whatsappId: { $in: pairs.map((p) => p.lid) },
  };
  const [users, players, fishers, wallets, group] = await Promise.all([
    getUserCollection().distinct("whatsappId", filter),
    getPlayerProfileCollection().distinct("whatsappId", filter),
    getFishingProfileCollection().distinct("whatsappId", filter),
    getWalletCollection().distinct("whatsappId", filter),
    getGroupCollection().findOne({ whatsappId: groupWhatsappId }),
  ]);
  const stored = new Set([
    ...users,
    ...players,
    ...fishers,
    ...wallets,
    ...(group?.mutedJids ?? []),
    ...(group?.mimickedJids ?? []),
  ]);
  for (const { lid, phone } of pairs) {
    if (stored.has(lid))
      await rekeyWhatsappIdentity(
        groupWhatsappId,
        lid,
        phone,
        walletRekey,
        profileRekeys,
      );
  }
}

async function rekeyLocked(
  groupWhatsappId: string,
  from: string,
  to: string,
  walletRekey: WalletRekey,
  profileRekeys: readonly ProfileRekey[],
): Promise<void> {
  // First: they also migrate profile data still kept on either user
  // document, which the user merge below would otherwise leave behind.
  for (const rekeyProfile of profileRekeys) {
    await rekeyProfile(groupWhatsappId, from, to);
  }

  const users = getUserCollection();
  const fromUser = await users.findOne({ groupWhatsappId, whatsappId: from });
  if (!fromUser) {
    await walletRekey(groupWhatsappId, from, to);
    await rekeyModerationLists(groupWhatsappId, from, to);
    return;
  }

  const toUser = await users.findOne({ groupWhatsappId, whatsappId: to });
  if (!toUser) {
    await users.updateOne({ _id: fromUser._id }, { $set: { whatsappId: to } });
  } else {
    await users.updateOne(
      { _id: toUser._id },
      { $set: mergeMembership(toUser, fromUser) },
    );
    await users.deleteOne({ _id: fromUser._id });
  }

  await walletRekey(groupWhatsappId, from, to);
  await rekeyModerationLists(groupWhatsappId, from, to);
  logger.info("[identity] Rekeyed user JID in group", {
    groupWhatsappId,
    from,
    to,
  });
}

/** The user document only keeps membership: message count and admin flag. */
function mergeMembership(keep: User, donor: User) {
  return {
    totalMessagesSent: Math.max(
      keep.totalMessagesSent ?? 0,
      donor.totalMessagesSent ?? 0,
    ),
    isAdmin: Boolean(keep.isAdmin || donor.isAdmin),
  };
}

export async function rekeyWallet(
  groupWhatsappId: string,
  from: string,
  to: string,
): Promise<void> {
  const wallets = getWalletCollection();
  const fromWallet = await wallets.findOne({
    groupWhatsappId,
    whatsappId: from,
  });
  if (!fromWallet) return;

  const toWallet = await wallets.findOne({ groupWhatsappId, whatsappId: to });
  if (!toWallet) {
    await wallets.updateOne(
      { _id: fromWallet._id },
      { $set: { whatsappId: to } },
    );
    return;
  }

  await wallets.updateOne(
    { _id: toWallet._id },
    {
      $inc: { balance: fromWallet.balance ?? 0 },
      // Keep the latest claim so a merge never allows a second payday.
      ...(fromWallet.lastPaydayAt
        ? { $max: { lastPaydayAt: fromWallet.lastPaydayAt } }
        : {}),
    },
  );
  await wallets.deleteOne({ _id: fromWallet._id });
}

async function rekeyModerationLists(
  groupWhatsappId: string,
  from: string,
  to: string,
): Promise<void> {
  const groups = getGroupCollection();
  const group = await groups.findOne({ whatsappId: groupWhatsappId });
  if (!group) return;

  const muted = group.mutedJids ?? [];
  const mimicked = group.mimickedJids ?? [];
  if (!muted.includes(from) && !mimicked.includes(from)) return;

  await groups.updateOne(
    { whatsappId: groupWhatsappId },
    {
      $pull: { mutedJids: from, mimickedJids: from },
    },
  );
  if (muted.includes(from)) {
    await groups.updateOne(
      { whatsappId: groupWhatsappId },
      { $addToSet: { mutedJids: to } },
    );
  }
  if (mimicked.includes(from)) {
    await groups.updateOne(
      { whatsappId: groupWhatsappId },
      { $addToSet: { mimickedJids: to } },
    );
  }
}
