/** European single-zero wheel: 0–36. */
export type EuropeanNumber = number;

/** Clockwise pocket order starting at 0 (standard European layout). */
export const EUROPEAN_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

export const POCKET_COUNT = EUROPEAN_ORDER.length;
export const SECTOR_DEGREES = 360 / POCKET_COUNT;

const RED = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export type PocketColor = "green" | "red" | "black";

export function isEuropeanNumber(n: number): n is EuropeanNumber {
  return Number.isInteger(n) && n >= 0 && n <= 36;
}

export function pocketIndex(n: number): number {
  if (!isEuropeanNumber(n)) {
    throw new Error(`Invalid European roulette number: ${n}`);
  }
  const i = EUROPEAN_ORDER.indexOf(n as (typeof EUROPEAN_ORDER)[number]);
  if (i < 0) {
    throw new Error(`Number ${n} missing from EUROPEAN_ORDER`);
  }
  return i;
}

export function pocketColor(n: number): PocketColor {
  if (n === 0) return "green";
  return RED.has(n) ? "red" : "black";
}

/**
 * Clockwise rotation (degrees) so the center of pocket `n` sits under the top pointer.
 * Pocket centers are drawn at `(index + 0.5) * SECTOR` clockwise from top when rotation is 0.
 */
export function landingRotationDegrees(n: number): number {
  const i = pocketIndex(n);
  const centerFromTop = (i + 0.5) * SECTOR_DEGREES;
  return (360 - centerFromTop + 360) % 360;
}

/** Uniform random European result. */
export function spinEuropean(): EuropeanNumber {
  const i = Math.floor(Math.random() * POCKET_COUNT);
  return EUROPEAN_ORDER[i]!;
}
