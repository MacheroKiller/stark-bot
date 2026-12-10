import { handValue, isBust, isNaturalBlackjack, type Card } from "./cards";

export type BlackjackOutcome = "blackjack" | "win" | "push" | "lose";

export function dealerShouldHit(cards: readonly Card[]): boolean {
  return handValue(cards) <= 16;
}

export function resolveBlackjackOutcome(
  playerCards: readonly Card[],
  dealerCards: readonly Card[],
): BlackjackOutcome {
  const playerBlackjack = isNaturalBlackjack(playerCards);
  const dealerBlackjack = isNaturalBlackjack(dealerCards);

  if (isBust(playerCards)) return "lose";

  if (dealerBlackjack) {
    return playerBlackjack ? "push" : "lose";
  }

  if (playerBlackjack) return "blackjack";

  if (isBust(dealerCards)) return "win";

  const playerTotal = handValue(playerCards);
  const dealerTotal = handValue(dealerCards);

  if (playerTotal > dealerTotal) return "win";
  if (playerTotal < dealerTotal) return "lose";
  return "push";
}

/**
 * Amount credited back to the player.
 * Stake was already taken when the hand started.
 */
export function blackjackCredit(
  stake: number,
  outcome: BlackjackOutcome,
): number {
  if (outcome === "blackjack") {
    return stake + Math.floor((stake * 3) / 2);
  }
  if (outcome === "win") return stake * 2;
  if (outcome === "push") return stake;
  return 0;
}

export function blackjackProfit(
  stake: number,
  outcome: BlackjackOutcome,
): number {
  return Math.max(0, blackjackCredit(stake, outcome) - stake);
}
