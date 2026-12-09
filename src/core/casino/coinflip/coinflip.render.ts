import type { CoinSide } from "./coin";
import { isCoinSide } from "./coin";
import { encodeCoinflipGif } from "./coinflip.gif";

/**
 * Renders a coin toss as WhatsApp-compatible MP4 (gifPlayback).
 * Lands on `result` (head | tail).
 */
export async function renderCoinflipGif(result: CoinSide): Promise<Buffer> {
  if (!isCoinSide(result)) {
    throw new Error(`Invalid coinflip result: ${String(result)}`);
  }
  return encodeCoinflipGif(result);
}
