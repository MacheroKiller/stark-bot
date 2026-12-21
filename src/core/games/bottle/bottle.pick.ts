export type Rng = () => number;

/**
 * Picks two distinct participant JIDs at random.
 * Throws if fewer than 2 participants.
 */
export function pickTwoDistinct(
  participants: readonly string[],
  rng: Rng = Math.random,
): [string, string] {
  if (participants.length < 2) {
    throw new Error("Need at least 2 participants");
  }

  const a = Math.floor(rng() * participants.length);
  let b = Math.floor(rng() * participants.length);
  if (b === a) {
    b = (a + 1) % participants.length;
  }
  return [participants[a]!, participants[b]!];
}
