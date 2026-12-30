/**
 * Minecraft-inspired fishing rolls: miss → category → item.
 * Category weights start near MC (fish 85 / junk 10 / treasure 5),
 * shifted by Luck of the Sea and rod rarityMultiplier.
 */

import type { FishingRod } from "./rods.catalog";
import {
  MEGALODON_ID,
  lootInCategory,
  type FishingLootCategory,
  type FishingLootItem,
} from "./loot.catalog";
import type { EnchantLevel } from "./anvil.pricing";

export interface RodEnchantments {
  luckOfTheSea: EnchantLevel;
  lure: EnchantLevel;
}

export type FishRollResult =
  | { kind: "miss" }
  | { kind: "catch"; item: FishingLootItem; category: FishingLootCategory };

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function pickWeighted<T extends { weight: number }>(
  items: readonly T[],
  random: () => number,
): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = random() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return items[items.length - 1]!;
}

/**
 * Base miss chance ~22%, reduced by rod tier and Lure.
 * Floor ~5% so empty bites still happen.
 */
export function missChance(rod: FishingRod, enchants: RodEnchantments): number {
  const lureRelief = enchants.lure * 0.025;
  const tierRelief = (rod.rarityMultiplier - 0.55) * 0.12;
  return clamp01(0.22 - lureRelief - tierRelief);
}

/**
 * MC-like category weights after Luck of the Sea, then scale treasure by rod.
 */
export function categoryWeights(
  rod: FishingRod,
  luck: EnchantLevel,
): { fish: number; junk: number; treasure: number } {
  // Approx MC LotS shifts from unenchanted 85 / 10 / 5
  const luckTable: Record<
    EnchantLevel,
    { fish: number; junk: number; treasure: number }
  > = {
    0: { fish: 85, junk: 10, treasure: 5 },
    1: { fish: 84.85, junk: 8.08, treasure: 7.07 },
    2: { fish: 84.69, junk: 6.12, treasure: 9.18 },
    3: { fish: 84.54, junk: 4.12, treasure: 11.34 },
  };
  const base = luckTable[luck];
  const treasure = base.treasure * rod.rarityMultiplier;
  // Keep fish+junk absorbing the difference so weights stay positive.
  const scale = (100 - treasure) / (base.fish + base.junk);
  return {
    fish: base.fish * scale,
    junk: base.junk * scale,
    treasure,
  };
}

/**
 * Item weights within a category. Better rods make the megalodon more
 * likely, like treasure: its 0,5 % of fish is the gold rod's (×1.0) chance.
 */
export function lootWeights(
  category: FishingLootCategory,
  rod: FishingRod,
): FishingLootItem[] {
  return lootInCategory(category).map((item) =>
    item.id === MEGALODON_ID
      ? { ...item, weight: item.weight * rod.rarityMultiplier }
      : item,
  );
}

/** Chance that a fish catch is the megalodon with this rod (0–1). */
export function megalodonChance(rod: FishingRod): number {
  const fish = lootWeights("fish", rod);
  const total = fish.reduce((sum, item) => sum + item.weight, 0);
  const megalodon = fish.find((item) => item.id === MEGALODON_ID);
  return megalodon ? megalodon.weight / total : 0;
}

export function rollFishingCatch(
  rod: FishingRod,
  enchants: RodEnchantments,
  random: () => number = Math.random,
): FishRollResult {
  if (random() < missChance(rod, enchants)) {
    return { kind: "miss" };
  }

  const weights = categoryWeights(rod, enchants.luckOfTheSea);
  const category = pickWeighted(
    [
      { category: "fish" as const, weight: weights.fish },
      { category: "junk" as const, weight: weights.junk },
      { category: "treasure" as const, weight: weights.treasure },
    ],
    random,
  ).category;

  const item = pickWeighted(lootWeights(category, rod), random);
  return { kind: "catch", item, category };
}
