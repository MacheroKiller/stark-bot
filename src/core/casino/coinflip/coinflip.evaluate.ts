import type { CoinSide } from "./coin";

/** Win when the player's call matches the flip. */
export function didCallWin(call: CoinSide, result: CoinSide): boolean {
  return call === result;
}
