import type { RouletteBet } from "./roulette.bets";
import { didBetWin } from "./roulette.evaluate";

/** Straight-up European payout (to 1). */
const STRAIGHT_ODDS = 35;
/** Even-money outside bets (to 1). */
const EVEN_MONEY_ODDS = 1;

/**
 * Profit multiplier (to 1) if the bet wins for this result; otherwise null.
 */
export function getRouletteOdds(
  bet: RouletteBet,
  result: number,
): number | null {
  if (!didBetWin(bet, result)) return null;

  switch (bet.type) {
    case "straight":
      return STRAIGHT_ODDS;
    case "red":
    case "black":
    case "even":
    case "odd":
      return EVEN_MONEY_ODDS;
    default:
      return null;
  }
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
