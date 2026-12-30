import type { User, UserInventory } from "../../interfaces/user.interface";
import { getGroupCollection } from "../../models/group.model";
import { getUserCollection } from "../../models/user.model";
import { getWalletCollection } from "../../models/wallet.model";
import { addToStacks } from "../PlayerService/inventory-stacks";
import { normalizeUserJid } from "../../../shared/utils/jid/jid";
import logger from "../../../shared/utils/logger/logger";

function mergeStacks(
  a: { id: string; qty: number }[] | undefined,
  b: { id: string; qty: number }[] | undefined,
): { id: string; qty: number }[] {
  let out = [...(a ?? [])];
  for (const stack of b ?? []) {
    out = addToStacks(out, stack.id, stack.qty);
  }
  return out;
}

function mergeInventory(
  into: UserInventory,
  from: UserInventory,
): UserInventory {
  return {
    hand: into.hand?.length ? into.hand : (from.hand ?? []),
    potions: mergeStacks(into.potions, from.potions),
    drugs: mergeStacks(into.drugs, from.drugs),
    fish: mergeStacks(into.fish, from.fish),
    enchantBooks: mergeStacks(into.enchantBooks, from.enchantBooks),
    fishingRod: into.fishingRod ?? from.fishingRod ?? null,
  };
}

/** Moves a wallet; production passes the one that respects active races. */
export type WalletRekey = (
  groupWhatsappId: string,
  from: string,
  to: string,
) => Promise<void>;

/**
 * Moves a player's persisted identity from `fromJid` → `toJid` inside a group
 * (user doc, wallet, mute/mimic lists). Used when Baileys starts sending the
 * phone JID after previously using a LID (or the reverse).
 */
export async function rekeyWhatsappIdentity(
  groupWhatsappId: string,
  fromJid: string,
  toJid: string,
  walletRekey: WalletRekey = rekeyWallet,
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
    .then(() => rekeyLocked(groupWhatsappId, from, to, walletRekey));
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
): Promise<void> {
  if (pairs.length === 0) return;
  const filter = {
    groupWhatsappId,
    whatsappId: { $in: pairs.map((p) => p.lid) },
  };
  const [users, wallets, group] = await Promise.all([
    getUserCollection().distinct("whatsappId", filter),
    getWalletCollection().distinct("whatsappId", filter),
    getGroupCollection().findOne({ whatsappId: groupWhatsappId }),
  ]);
  const stored = new Set([
    ...users,
    ...wallets,
    ...(group?.mutedJids ?? []),
    ...(group?.mimickedJids ?? []),
  ]);
  for (const { lid, phone } of pairs) {
    if (stored.has(lid))
      await rekeyWhatsappIdentity(groupWhatsappId, lid, phone, walletRekey);
  }
}

async function rekeyLocked(
  groupWhatsappId: string,
  from: string,
  to: string,
  walletRekey: WalletRekey,
): Promise<void> {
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
    const merged = mergePlayer(toUser, fromUser);
    await users.updateOne(
      { _id: toUser._id },
      {
        $set: {
          inventory: merged.inventory,
          fishingXp: merged.fishingXp,
          hasAnvil: merged.hasAnvil,
          rodEnchantments: merged.rodEnchantments,
          ownedWeaponIds: merged.ownedWeaponIds,
          ownedLuxuryIds: merged.ownedLuxuryIds,
          hp: merged.hp,
          totalMessagesSent: merged.totalMessagesSent,
          isAdmin: merged.isAdmin || toUser.isAdmin || fromUser.isAdmin,
        },
      },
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

function mergePlayer(keep: User, donor: User): User {
  const inventory = mergeInventory(
    keep.inventory ?? {
      hand: [],
      potions: [],
      drugs: [],
      fish: [],
      enchantBooks: [],
      fishingRod: null,
    },
    donor.inventory ?? {
      hand: [],
      potions: [],
      drugs: [],
      fish: [],
      enchantBooks: [],
      fishingRod: null,
    },
  );

  const keepLuck = keep.rodEnchantments?.luckOfTheSea ?? 0;
  const keepLure = keep.rodEnchantments?.lure ?? 0;
  const donorLuck = donor.rodEnchantments?.luckOfTheSea ?? 0;
  const donorLure = donor.rodEnchantments?.lure ?? 0;

  return {
    ...keep,
    inventory,
    fishingXp: Math.max(keep.fishingXp ?? 0, donor.fishingXp ?? 0),
    hasAnvil: Boolean(keep.hasAnvil || donor.hasAnvil),
    rodEnchantments: {
      luckOfTheSea: Math.max(keepLuck, donorLuck) as 0 | 1 | 2 | 3,
      lure: Math.max(keepLure, donorLure) as 0 | 1 | 2 | 3,
    },
    ownedWeaponIds: [
      ...new Set([
        ...(keep.ownedWeaponIds ?? []),
        ...(donor.ownedWeaponIds ?? []),
      ]),
    ],
    ownedLuxuryIds: [
      ...new Set([
        ...(keep.ownedLuxuryIds ?? []),
        ...(donor.ownedLuxuryIds ?? []),
      ]),
    ],
    hp: Math.max(keep.hp ?? 0, donor.hp ?? 0),
    totalMessagesSent: Math.max(
      keep.totalMessagesSent ?? 0,
      donor.totalMessagesSent ?? 0,
    ),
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
