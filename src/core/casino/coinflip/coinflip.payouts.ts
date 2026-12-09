import type { CoinSide } from "./coin";
import { didCallWin } from "./coinflip.evaluate";

/** Even-money payout (to 1). */
export const COINFLIP_ODDS = 1;

/**
 * Profit multiplier (to 1) if the call wins; otherwise null.
 */
export function getCoinflipOdds(
  call: CoinSide,
  result: CoinSide,
): number | null {
  return didCallWin(call, result) ? COINFLIP_ODDS : null;
}

/**
 * Total credit to the player on a win: stake returned + profit.
 * `stake * (odds + 1)`.
 */
export function payoutAmount(stake: number, odds: number): number {
  if (
    !Number.isSafeInteger(stake) ||
    stake < 0 ||
    !Number.isSafeInteger(odds) ||
    odds < 0
  ) {
    throw new Error(`Invalid payout inputs: stake=${stake} odds=${odds}`);
  }
  if (stake === 0) return 0;

  const total = stake * (odds + 1);
  if (!Number.isSafeInteger(total)) {
    throw new Error(`Payout overflow: stake=${stake} odds=${odds}`);
  }
  return total;
}

/** Net profit credited beyond the returned stake. */
export function profitAmount(stake: number, odds: number): number {
  if (
    !Number.isSafeInteger(stake) ||
    stake < 0 ||
    !Number.isSafeInteger(odds) ||
    odds < 0
  ) {
    throw new Error(`Invalid profit inputs: stake=${stake} odds=${odds}`);
  }
  if (stake === 0) return 0;

  const profit = stake * odds;
  if (!Number.isSafeInteger(profit)) {
    throw new Error(`Profit overflow: stake=${stake} odds=${odds}`);
  }
  return profit;
}
