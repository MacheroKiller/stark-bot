import type { Card } from "./cards";
import {
  encodeBlackjackFinalGif,
  encodeBlackjackOpeningGif,
} from "./blackjack.gif";

export async function renderBlackjackOpeningGif(
  dealerCards: readonly Card[],
): Promise<Buffer> {
  return encodeBlackjackOpeningGif(dealerCards);
}

export async function renderBlackjackFinalGif(
  dealerCards: readonly Card[],
): Promise<Buffer> {
  return encodeBlackjackFinalGif(dealerCards);
}
