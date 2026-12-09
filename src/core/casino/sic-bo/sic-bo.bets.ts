export type SicBoBetType =
  | "total"
  | "small"
  | "big"
  | "odd"
  | "even"
  | "single"
  | "double"
  | "triple";

export interface SicBoBet {
  userJid: string;
  type: SicBoBetType;
  amount: number;
  /** Used by total (4–17) and face bets (1–6). */
  value?: number;
  /** Baileys pushName at bet time (optional metadata). */
  displayName?: string;
}

export type PlaceBetResult =
  | { ok: true; bet: SicBoBet }
  | { ok: false; reason: "already_bet" };

/**
 * In-memory Sic Bo round book.
 * At most one bet per user per group round.
 */
export class SicBoBetBook {
  private readonly rounds = new Map<string, Map<string, SicBoBet>>();

  hasBet(groupJid: string, userJid: string): boolean {
    return this.rounds.get(groupJid)?.has(userJid) === true;
  }

  getBets(groupJid: string): SicBoBet[] {
    const round = this.rounds.get(groupJid);
    if (!round) return [];
    return [...round.values()];
  }

  placeBet(groupJid: string, bet: SicBoBet): PlaceBetResult {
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
export const sicBoBetBook = new SicBoBetBook();
