import type {
  InventoryItem,
  RodEnchantments,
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

/** Equips a rod and writes its enchantments in the same update. */
export async function setFishingRodWithEnchants(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  item: InventoryItem,
  enchants: RodEnchantments,
): Promise<User> {
  await ensurePlayer(groupWhatsappId, whatsappId);

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    {
      $set: {
        "inventory.fishingRod": item,
        rodEnchantments: {
          luckOfTheSea: enchants.luckOfTheSea,
          lure: enchants.lure,
        },
      },
    },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to setFishingRodWithEnchants for ${whatsappId} in ${groupWhatsappId}`,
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

/**
 * Applies a book: takes it and the XP, and sets the rod enchant to `level`.
 * One atomic update, so nothing is spent unless everything still holds.
 * @returns Updated user, or `null` if the book, the XP or the level fail.
 */
export async function applyEnchantBook(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  book: { id: string; kind: "luck" | "lure"; level: 1 | 2 | 3; xpCost: number },
): Promise<User | null> {
  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const owned = player.inventory.enchantBooks ?? [];
  const books = removeFromStacks(owned, book.id, 1);
  if (!books) return null;

  const field =
    book.kind === "luck"
      ? "rodEnchantments.luckOfTheSea"
      : "rodEnchantments.lure";
  return getUserCollection().findOneAndUpdate(
    {
      whatsappId,
      groupWhatsappId,
      fishingXp: { $gte: book.xpCost },
      [field]: { $lt: book.level },
      // Unchanged since it was read (another command may run in between).
      "inventory.enchantBooks": owned,
    },
    {
      $set: { "inventory.enchantBooks": books, [field]: book.level },
      $inc: { fishingXp: -book.xpCost },
    },
    { returnDocument: "after" },
  );
}

/**
 * Turns `qty` copies of one book into one `toId` book, paying XP. Atomic.
 * @returns Updated user, or `null` if the books or the XP are missing.
 */
export async function combineEnchantBooks(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  recipe: { fromId: string; qty: number; toId: string; xpCost: number },
): Promise<User | null> {
  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const owned = player.inventory.enchantBooks ?? [];
  const left = removeFromStacks(owned, recipe.fromId, recipe.qty);
  if (!left) return null;

  return getUserCollection().findOneAndUpdate(
    {
      whatsappId,
      groupWhatsappId,
      fishingXp: { $gte: recipe.xpCost },
      "inventory.enchantBooks": owned,
    },
    {
      $set: { "inventory.enchantBooks": addToStacks(left, recipe.toId, 1) },
      $inc: { fishingXp: -recipe.xpCost },
    },
    { returnDocument: "after" },
  );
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
