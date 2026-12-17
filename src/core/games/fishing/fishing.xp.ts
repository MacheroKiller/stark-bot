/** Random fishing XP gained per cast (Minecraft-ish 1–6 range). */

export const FISHING_XP_MIN = 1;
export const FISHING_XP_MAX = 6;

/**
 * Rolls XP for a completed `/fish` cast.
 * Catches lean slightly higher than misses.
 */
export function rollFishingXp(
  kind: "miss" | "catch",
  random: () => number = Math.random,
): number {
  if (kind === "miss") {
    // 1–3
    return FISHING_XP_MIN + Math.floor(random() * 3);
  }
  // 2–6
  return 2 + Math.floor(random() * (FISHING_XP_MAX - 1));
}
