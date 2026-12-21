import type { ClientSession } from "mongodb";
import type { User, UserInventory } from "../../interfaces/user.interface";
import { getGroupCollection } from "../../models/group.model";
import { getUserCollection } from "../../models/user.model";
import { getWalletCollection } from "../../models/wallet.model";
import { addToStacks } from "./inventory-stacks";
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

/**
 * Moves a player's persisted identity from `fromJid` → `toJid` inside a group
 * (user doc, wallet, mute/mimic lists). Used when Baileys starts sending the
 * phone JID after previously using a LID (or the reverse).
 */
export async function rekeyWhatsappIdentity(
  groupWhatsappId: string,
  fromJid: string,
  toJid: string,
  walletRekey = rekeyWallet,
): Promise<void> {
  const from = normalizeUserJid(fromJid);
  const to = normalizeUserJid(toJid);
  if (!from || !to || from === to) return;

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
  session?: ClientSession,
): Promise<void> {
  const wallets = getWalletCollection();
  const options = session ? ([{ session }] as const) : ([] as const);
  const fromWallet = await wallets.findOne(
    { groupWhatsappId, whatsappId: from },
    ...options,
  );
  if (!fromWallet) return;

  const toWallet = await wallets.findOne(
    { groupWhatsappId, whatsappId: to },
    ...options,
  );
  if (!toWallet) {
    await wallets.updateOne(
      { _id: fromWallet._id },
      { $set: { whatsappId: to } },
      ...options,
    );
    return;
  }

  await wallets.updateOne(
    { _id: toWallet._id },
    {
      $set: {
        balance: (toWallet.balance ?? 0) + (fromWallet.balance ?? 0),
      },
    },
    ...options,
  );
  await wallets.deleteOne({ _id: fromWallet._id }, ...options);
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
