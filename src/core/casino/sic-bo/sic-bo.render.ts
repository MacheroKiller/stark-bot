import sharp from "sharp";
import type { DieValue } from "./dice";
import { buildSicBoSvg } from "./sic-bo.svg";

/** Renders a Sic Bo roll SVG to a PNG buffer for WhatsApp. */
export async function renderSicBoPng(
  dice: readonly [DieValue, DieValue, DieValue],
): Promise<Buffer> {
  const svg = buildSicBoSvg(dice);
  return sharp(Buffer.from(svg)).png().toBuffer();
}
