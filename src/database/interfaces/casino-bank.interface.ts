/**
 * Global casino house bank (singleton).
 * `balance` may go negative so winners are always paid.
 * `games.<id>.net` is cumulative house PnL for that game (stakes in − payouts out).
 */
export type CasinoGameId = "sicBo" | "roulette" | "coinflip" | "blackjack";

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
  };
  createdAt: Date;
  updatedAt: Date;
}
