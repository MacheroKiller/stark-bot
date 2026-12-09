export type RouletteBetType = "straight" | "red" | "black" | "even" | "odd";

export interface RouletteBet {
  userJid: string;
  type: RouletteBetType;
  /**
   * Stake size.
   * Straight: applied to each listed pocket (total debit = amount × values.length).
   * Outside (red/black/even/odd): single stake.
   */
  amount: number;
  /** Straight pockets 0–36; empty for outside bets. */
  values: number[];
  /** Baileys pushName at bet time (optional metadata). */
  displayName?: string;
}

export type PlaceBetResult =
  | { ok: true; bet: RouletteBet }
  | { ok: false; reason: "already_bet" };

/**
 * In-memory Roulette round book.
 * At most one bet per user per group round.
 */
export class RouletteBetBook {
  private readonly rounds = new Map<string, Map<string, RouletteBet>>();

  hasBet(groupJid: string, userJid: string): boolean {
    return this.rounds.get(groupJid)?.has(userJid) === true;
  }

  getBets(groupJid: string): RouletteBet[] {
    const round = this.rounds.get(groupJid);
    if (!round) return [];
    return [...round.values()];
  }

  placeBet(groupJid: string, bet: RouletteBet): PlaceBetResult {
    let round = this.rounds.get(groupJid);
    if (!round) {
      round = new Map();
      this.rounds.set(groupJid, round);
    }

    if (round.has(bet.userJid)) {
      return { ok: false, reason: "already_bet" };
    }

    round.set(bet.userJid, bet);
    return { ok: true, bet };
  }

  clearBets(groupJid: string): void {
    this.rounds.delete(groupJid);
  }
}

/** Shared singleton for the running bot process. */
export const rouletteBetBook = new RouletteBetBook();
