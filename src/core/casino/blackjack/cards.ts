export type Suit = "hearts" | "diamonds" | "clubs" | "spades";
export type Rank =
  | "A"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "J"
  | "Q"
  | "K";

export interface Card {
  suit: Suit;
  rank: Rank;
}

export const SUITS: readonly Suit[] = ["hearts", "diamonds", "clubs", "spades"];
export const RANKS: readonly Rank[] = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];

export const SUIT_EMOJI: Record<Suit, string> = {
  hearts: "♥️",
  diamonds: "♦️",
  clubs: "♣️",
  spades: "♠️",
};

export const DECK_COUNT = 6;

export function formatCard(card: Card): string {
  return `${SUIT_EMOJI[card.suit]} ${card.rank}`;
}

export function formatCards(cards: readonly Card[]): string {
  return cards.map(formatCard).join(" · ");
}

export function cardPointValue(rank: Rank): number {
  if (rank === "A") return 11;
  if (rank === "J" || rank === "Q" || rank === "K" || rank === "10") return 10;
  return Number(rank);
}

/** Best blackjack total: aces count as 11 or 1. */
export function handValue(cards: readonly Card[]): number {
  let total = 0;
  let aces = 0;

  for (const card of cards) {
    total += cardPointValue(card.rank);
    if (card.rank === "A") aces += 1;
  }

  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  return total;
}

export function isNaturalBlackjack(cards: readonly Card[]): boolean {
  return cards.length === 2 && handValue(cards) === 21;
}

export function isBust(cards: readonly Card[]): boolean {
  return handValue(cards) > 21;
}

export function createShoe(deckCount = DECK_COUNT): Card[] {
  const shoe: Card[] = [];
  for (let deck = 0; deck < deckCount; deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        shoe.push({ suit, rank });
      }
    }
  }
  return shoe;
}

export function shuffleShoe(
  shoe: Card[],
  rng: () => number = Math.random,
): Card[] {
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const current = shoe[i]!;
    shoe[i] = shoe[j]!;
    shoe[j] = current;
  }
  return shoe;
}

export function drawCard(shoe: Card[]): Card {
  const card = shoe.pop();
  if (!card) {
    throw new Error("Blackjack shoe is empty");
  }
  return card;
}
