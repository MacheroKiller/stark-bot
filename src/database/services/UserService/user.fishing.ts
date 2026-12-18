import type {
  InventoryItem,
  RodEnchantments,
  RodEnchantLevel,
  User,
} from "../../interfaces/user.interface";
import { DEFAULT_ROD_ENCHANTMENTS } from "../../interfaces/user.interface";
import { getUserCollection } from "../../models/user.model";
import { addToStacks, removeFromStacks } from "./inventory-stacks";

type EnsurePlayer = (
  groupWhatsappId: string,
  whatsappId: string,
) => Promise<User>;

export async function setFishingRod(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  item: InventoryItem,
): Promise<User> {
  await ensurePlayer(groupWhatsappId, whatsappId);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    {
      $set: {
        "inventory.fishingRod": item,
        rodEnchantments: { ...DEFAULT_ROD_ENCHANTMENTS },
      },
    },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to setFishingRod for ${whatsappId} in ${groupWhatsappId}`,
    );
  }
  return user;
}

export async function setHasAnvil(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
): Promise<User> {
  await ensurePlayer(groupWhatsappId, whatsappId);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { hasAnvil: true } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to setHasAnvil for ${whatsappId} in ${groupWhatsappId}`,
    );
  }
  return user;
}

export async function setRodEnchantments(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  enchants: RodEnchantments,
): Promise<User> {
  await ensurePlayer(groupWhatsappId, whatsappId);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { rodEnchantments: enchants } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to setRodEnchantments for ${whatsappId} in ${groupWhatsappId}`,
    );
  }
  return user;
}

export async function upgradeRodEnchant(
  ensurePlayer: EnsurePlayer,
  setEnchants: (
    groupWhatsappId: string,
    whatsappId: string,
    enchants: RodEnchantments,
  ) => Promise<User>,
  groupWhatsappId: string,
  whatsappId: string,
  kind: "luck" | "lure",
): Promise<User | null> {
  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const current = player.rodEnchantments ?? { ...DEFAULT_ROD_ENCHANTMENTS };
  const key = kind === "luck" ? "luckOfTheSea" : "lure";
  const level = current[key] as RodEnchantLevel;
  if (level >= 3) return null;

  const next: RodEnchantments = {
    ...current,
    [key]: (level + 1) as RodEnchantLevel,
  };
  return setEnchants(groupWhatsappId, whatsappId, next);
}

export async function addFishLoot(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  lootId: string,
  qty = 1,
): Promise<User> {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new Error("qty must be a positive integer");
  }

  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const fish = addToStacks(player.inventory.fish ?? [], lootId, qty);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { "inventory.fish": fish } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to addFishLoot for ${whatsappId} in ${groupWhatsappId}`,
    );
  }
  return user;
}

export async function addEnchantBook(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  bookId: string,
  qty = 1,
): Promise<User> {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new Error("qty must be a positive integer");
  }

  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const books = addToStacks(player.inventory.enchantBooks ?? [], bookId, qty);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { "inventory.enchantBooks": books } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to addEnchantBook for ${whatsappId} in ${groupWhatsappId}`,
    );
  }
  return user;
}

export async function removeEnchantBook(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  bookId: string,
  qty = 1,
): Promise<User | null> {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new Error("qty must be a positive integer");
  }

  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const next = removeFromStacks(
    player.inventory.enchantBooks ?? [],
    bookId,
    qty,
  );
  if (!next) return null;

  return getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { "inventory.enchantBooks": next } },
    { returnDocument: "after" },
  );
}

export async function removeFishLoot(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  lootId: string,
  qty = 1,
): Promise<User | null> {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new Error("qty must be a positive integer");
  }

  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const next = removeFromStacks(player.inventory.fish ?? [], lootId, qty);
  if (!next) return null;

  return getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { "inventory.fish": next } },
    { returnDocument: "after" },
  );
}

export async function addFishingXp(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  amount: number,
): Promise<{ gained: number; total: number; user: User }> {
  if (!Number.isInteger(amount) || amount < 1) {
    throw new Error("amount must be a positive integer");
  }

  await ensurePlayer(groupWhatsappId, whatsappId);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $inc: { fishingXp: amount } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to addFishingXp for ${whatsappId} in ${groupWhatsappId}`,
    );
  }

  return {
    gained: amount,
    total: user.fishingXp ?? amount,
    user,
  };
}

export async function spendFishingXp(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  amount: number,
): Promise<User | null> {
  if (!Number.isInteger(amount) || amount < 1) {
    throw new Error("amount must be a positive integer");
  }

  await ensurePlayer(groupWhatsappId, whatsappId);

  return getUserCollection().findOneAndUpdate(
    {
      whatsappId,
      groupWhatsappId,
      fishingXp: { $gte: amount },
    },
    { $inc: { fishingXp: -amount } },
    { returnDocument: "after" },
  );
}

export async function clearFishLoot(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
): Promise<{ removed: { id: string; qty: number }[]; user: User }> {
  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const removed = [...(player.inventory.fish ?? [])];

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    { $set: { "inventory.fish": [] } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to clearFishLoot for ${whatsappId} in ${groupWhatsappId}`,
    );
  }
  return { removed, user };
}
