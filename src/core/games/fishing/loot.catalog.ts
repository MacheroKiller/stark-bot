/**
 * Minecraft-style fishing loot: fish, junk, treasure (+ sell prices).
 */

import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";

/** The shark: rarest fish, announced loudly when caught. */
export const MEGALODON_ID = "megalodon";

export type FishingLootCategory = "fish" | "junk" | "treasure";

export interface FishingLootItem {
  id: string;
  name: string;
  category: FishingLootCategory;
  /** Relative weight within its category (MC-style). */
  weight: number;
  sellPrice: number;
}

/** Original fish (MC-like relative weights). */
const FISH_ITEMS: readonly FishingLootItem[] = [
  {
    id: "raw-cod",
    name: "Bacalao crudo",
    category: "fish",
    weight: 59,
    sellPrice: 53,
  },
  {
    id: "raw-salmon",
    name: "Salmón crudo",
    category: "fish",
    weight: 25,
    sellPrice: 90,
  },
  {
    id: "pufferfish",
    name: "Pez globo",
    category: "fish",
    weight: 13,
    sellPrice: 165,
  },
  {
    id: "tropical-fish",
    name: "Pez tropical",
    category: "fish",
    weight: 2,
    sellPrice: 240,
  },
];

/**
 * Later additions. Players type these catalog numbers in `/trade`, so new
 * items always go at the end of FISHING_LOOT.
 */
const EXTRA_FISH_ITEMS: readonly FishingLootItem[] = [
  {
    id: "sardine",
    name: "Sardina",
    category: "fish",
    weight: 34,
    sellPrice: 38,
  },
  { id: "trout", name: "Trucha", category: "fish", weight: 20, sellPrice: 75 },
  { id: "carp", name: "Carpa", category: "fish", weight: 16, sellPrice: 68 },
  {
    id: "catfish",
    name: "Bagre",
    category: "fish",
    weight: 12,
    sellPrice: 105,
  },
  { id: "tuna", name: "Atún", category: "fish", weight: 6, sellPrice: 195 },
  { id: "eel", name: "Anguila", category: "fish", weight: 5, sellPrice: 180 },
  {
    id: "swordfish",
    name: "Pez espada",
    category: "fish",
    weight: 2,
    sellPrice: 450,
  },
  { id: "shark", name: "Tiburón", category: "fish", weight: 1, sellPrice: 900 },
  {
    id: "golden-koi",
    name: "Koi dorado",
    category: "fish",
    weight: 0.3,
    sellPrice: 2_250,
  },
];

/** Always 0,5 % of the fish (gold rod), however many species there are. */
const MEGALODON: FishingLootItem = {
  id: MEGALODON_ID,
  name: "MEGALODÓN",
  category: "fish",
  weight:
    [...FISH_ITEMS, ...EXTRA_FISH_ITEMS].reduce((sum, i) => sum + i.weight, 0) /
    199,
  sellPrice: 20_000,
};

/** Junk category (approx MC weights). */
const JUNK_ITEMS: readonly FishingLootItem[] = [
  {
    id: "lily-pad",
    name: "Nenúfar",
    category: "junk",
    weight: 17,
    sellPrice: 15,
  },
  { id: "bone", name: "Hueso", category: "junk", weight: 10, sellPrice: 20 },
  { id: "bowl", name: "Cuenco", category: "junk", weight: 10, sellPrice: 12 },
  { id: "leather", name: "Cuero", category: "junk", weight: 10, sellPrice: 25 },
  {
    id: "leather-boots",
    name: "Botas de cuero",
    category: "junk",
    weight: 10,
    sellPrice: 30,
  },
  {
    id: "rotten-flesh",
    name: "Carne podrida",
    category: "junk",
    weight: 10,
    sellPrice: 10,
  },
  {
    id: "tripwire-hook",
    name: "Gancho de hilo",
    category: "junk",
    weight: 10,
    sellPrice: 22,
  },
  {
    id: "water-bottle",
    name: "Frasco de agua",
    category: "junk",
    weight: 10,
    sellPrice: 18,
  },
  { id: "stick", name: "Palo", category: "junk", weight: 5, sellPrice: 8 },
  { id: "string", name: "Hilo", category: "junk", weight: 5, sellPrice: 15 },
  {
    id: "junk-rod",
    name: "Caña rota",
    category: "junk",
    weight: 2,
    sellPrice: 40,
  },
  {
    id: "ink-sac",
    name: "Saco de tinta",
    category: "junk",
    weight: 1,
    sellPrice: 45,
  },
];

/** Treasure category (equal MC weights). Enchant books go to enchantBooks bag. */
const TREASURE_ITEMS: readonly FishingLootItem[] = [
  {
    id: "bow",
    name: "Arco",
    category: "treasure",
    weight: 1,
    sellPrice: 3_750,
  },
  {
    id: "book-luck-1",
    name: "Libro · Luck of the Sea I",
    category: "treasure",
    weight: 1,
    sellPrice: 1_800,
  },
  {
    id: "book-luck-2",
    name: "Libro · Luck of the Sea II",
    category: "treasure",
    weight: 1,
    sellPrice: 3_750,
  },
  {
    id: "book-lure-1",
    name: "Libro · Lure I",
    category: "treasure",
    weight: 1,
    sellPrice: 1_500,
  },
  {
    id: "book-lure-2",
    name: "Libro · Lure II",
    category: "treasure",
    weight: 1,
    sellPrice: 3_000,
  },
  {
    id: "treasure-rod",
    name: "Caña encantada",
    category: "treasure",
    weight: 1,
    sellPrice: 4_500,
  },
  {
    id: "name-tag",
    name: "Etiqueta",
    category: "treasure",
    weight: 1,
    sellPrice: 6_000,
  },
  {
    id: "nautilus-shell",
    name: "Caparazón de nautilo",
    category: "treasure",
    weight: 1,
    sellPrice: 7_500,
  },
  {
    id: "saddle",
    name: "Silla de montar",
    category: "treasure",
    weight: 1,
    sellPrice: 10_500,
  },
  {
    id: "book-luck-3",
    name: "Libro · Luck of the Sea III",
    category: "treasure",
    weight: 1,
    sellPrice: 6_000,
  },
  {
    id: "book-lure-3",
    name: "Libro · Lure III",
    category: "treasure",
    weight: 1,
    sellPrice: 5_250,
  },
];

/** Loot ids that are stored as enchant books instead of sellable fish stacks. */
export function isEnchantBookLootId(id: string): boolean {
  return id.startsWith("book-luck-") || id.startsWith("book-lure-");
}

export const FISHING_LOOT: readonly FishingLootItem[] = [
  ...FISH_ITEMS,
  MEGALODON,
  ...JUNK_ITEMS,
  ...TREASURE_ITEMS,
  ...EXTRA_FISH_ITEMS,
];

export function getLootById(id: string): FishingLootItem | undefined {
  return FISHING_LOOT.find((item) => item.id === id);
}

/** 1-based index over the full loot catalog (for `/shop sell fish <n>` listing). */
export function getLootByIndex(index: number): FishingLootItem | undefined {
  if (!Number.isInteger(index) || index < 1) return undefined;
  return FISHING_LOOT[index - 1];
}

export function lootInCategory(
  category: FishingLootCategory,
): readonly FishingLootItem[] {
  return FISHING_LOOT.filter((item) => item.category === category);
}

export function formatLootSellPrice(price: number): string {
  return formatCopCurrency(price);
}

export interface OwnedFishingStack {
  /** 1-based catalog index (same as `/shop sell fish` and `/trade`). */
  index: number;
  id: string;
  name: string;
  qty: number;
}

export function ownedFishingStacks(
  fish: readonly { id: string; qty: number }[],
  books: readonly { id: string; qty: number }[],
): OwnedFishingStack[] {
  const qtyById = new Map<string, number>();
  for (const stack of fish) {
    if (stack.qty < 1 || isEnchantBookLootId(stack.id)) continue;
    qtyById.set(stack.id, (qtyById.get(stack.id) ?? 0) + stack.qty);
  }
  for (const stack of books) {
    if (stack.qty < 1) continue;
    qtyById.set(stack.id, (qtyById.get(stack.id) ?? 0) + stack.qty);
  }

  const owned: OwnedFishingStack[] = [];
  FISHING_LOOT.forEach((item, offset) => {
    const qty = qtyById.get(item.id) ?? 0;
    if (qty < 1) return;
    owned.push({
      index: offset + 1,
      id: item.id,
      name: item.name,
      qty,
    });
  });
  return owned;
}

export function ownedLootQty(
  fish: readonly { id: string; qty: number }[],
  books: readonly { id: string; qty: number }[],
  lootId: string,
): number {
  const bag = isEnchantBookLootId(lootId) ? books : fish;
  return bag.find((stack) => stack.id === lootId)?.qty ?? 0;
}

/** Sell value of owned loot. Enchant books are not money. */
export function fishingInventorySellValue(
  stacks: readonly OwnedFishingStack[],
): number {
  let total = 0;
  for (const stack of stacks) {
    if (isEnchantBookLootId(stack.id)) continue;
    const loot = getLootById(stack.id);
    total += (loot?.sellPrice ?? 0) * stack.qty;
  }
  return total;
}

export function formatFishingInventory(
  stacks: readonly OwnedFishingStack[],
): string {
  if (stacks.length === 0) {
    return "No tenés botín de pesca. Pescá con `/fish`.";
  }
  const lines = stacks.map((stack) => {
    const qty = `${stack.index}. ${stack.name} · x${stack.qty}`;
    if (isEnchantBookLootId(stack.id)) return qty;
    const unit = getLootById(stack.id)?.sellPrice ?? 0;
    return `${qty} · ${formatLootSellPrice(unit)}`;
  });
  const value = fishingInventorySellValue(stacks);
  return [
    "*Inventario*",
    "",
    ...lines,
    "",
    `Valor: *${formatLootSellPrice(value)}*`,
    "Trade: `/trade @user <n> <qty>`",
  ].join("\n");
}
