/**
 * Global casino house bank (singleton).
 * `balance` may go negative so winners are always paid.
 * `games.<id>.net` is cumulative house PnL for that game (stakes in − payouts out).
 */
export type CasinoGameId =
  "sicBo" | "roulette" | "coinflip" | "blackjack" | "race";

export interface CasinoGameLedger {
  net: number;
}

export interface CasinoBank {
  _id: "global";
  balance: number;
  games: {
    sicBo: CasinoGameLedger;
    roulette: CasinoGameLedger;
    coinflip: CasinoGameLedger;
    blackjack: CasinoGameLedger;
    race?: CasinoGameLedger;
  };
  /** Last applied race operation per group lifetime. */
  raceEffects?: Record<string, number>;
  createdAt: Date;
  updatedAt: Date;
}
