export type CoinSide = "head" | "tail";

const SIDES: readonly CoinSide[] = ["head", "tail"];

/** Fair coin flip — 50/50 head or tail. */
export function flipCoin(): CoinSide {
  return SIDES[Math.floor(Math.random() * SIDES.length)]!;
}

export function isCoinSide(value: string): value is CoinSide {
  return value === "head" || value === "tail";
}
