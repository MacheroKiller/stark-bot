import type { SicBoBet } from "./sic-bo.bets";
import { countFace, didBetWin, type SicBoDice } from "./sic-bo.evaluate";

/** Crown / MBS “to 1” odds for three-dice totals. */
const TOTAL_ODDS: Readonly<Record<number, number>> = {
  4: 62,
  5: 31,
  6: 18,
  7: 12,
  8: 8,
  9: 7,
  10: 6,
  11: 6,
  12: 7,
  13: 8,
  14: 12,
  15: 18,
  16: 31,
  17: 62,
};

/**
 * Profit multiplier (to 1) if the bet wins for this roll; otherwise null.
 * Single pays 1 / 2 / 12 depending on how many dice show the face.
 */
export function getSicBoOdds(bet: SicBoBet, dice: SicBoDice): number | null {
  if (!didBetWin(bet, dice)) return null;

  switch (bet.type) {
    case "small":
    case "big":
    case "odd":
    case "even":
      return 1;

    case "double":
      return 11;

    case "triple":
      return 180;

    case "total": {
      if (bet.value == null) return null;
      return TOTAL_ODDS[bet.value] ?? null;
    }

    case "single": {
      if (bet.value == null) return null;
      const n = countFace(dice, bet.value);
      if (n === 1) return 1;
      if (n === 2) return 2;
      if (n >= 3) return 12;
      return null;
    }

    default:
      return null;
  }
}

/**
 * Total credit to the player on a win: stake returned + profit.
 * `stake * (odds + 1)`. Stake 0 → 0.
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
