import type { Card } from "./cards";

export interface BlackjackHand {
  userJid: string;
  amount: number;
  cards: Card[];
  stood: boolean;
  busted: boolean;
  settled: boolean;
  displayName?: string;
}

export type PlaceHandResult =
  | { ok: true; hand: BlackjackHand }
  | { ok: false; reason: "already_bet" };

/** In-memory blackjack hands for the current group round. */
export class BlackjackHandBook {
  private readonly rounds = new Map<string, BlackjackHand[]>();

  getHands(groupJid: string): BlackjackHand[] {
    return this.rounds.get(groupJid) ?? [];
  }

  hasHand(groupJid: string, userJid: string): boolean {
    return this.getHands(groupJid).some((hand) => hand.userJid === userJid);
  }

  placeHand(groupJid: string, hand: BlackjackHand): PlaceHandResult {
    const hands = this.rounds.get(groupJid) ?? [];
    if (hands.some((item) => item.userJid === hand.userJid)) {
      return { ok: false, reason: "already_bet" };
    }
    hands.push(hand);
    this.rounds.set(groupJid, hands);
    return { ok: true, hand };
  }

  clearHands(groupJid: string): void {
    this.rounds.delete(groupJid);
  }
}

export const blackjackHandBook = new BlackjackHandBook();
