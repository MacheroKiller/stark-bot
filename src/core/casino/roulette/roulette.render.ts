import { encodeRouletteGif } from "./roulette.gif";
import { isEuropeanNumber } from "./wheel";

/**
 * Renders a European roulette spin as WhatsApp-compatible MP4 (gifPlayback).
 * Lands on `winningNumber`.
 */
export async function renderRouletteGif(
  winningNumber: number,
): Promise<Buffer> {
  if (!isEuropeanNumber(winningNumber)) {
    throw new Error(`Invalid roulette number: ${winningNumber}`);
  }
  return encodeRouletteGif(winningNumber);
}
