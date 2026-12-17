import sharp from "sharp";
import { QUOTE_CONFIG } from "./quote.config";

/**
 * PNG → WhatsApp static sticker: exactly 512×512 WebP, transparent padding
 * around the (unstretched) bubble, and ≤ 100 KB. Quality steps down only
 * when needed to fit the limit.
 */
export async function quotePngToStickerWebp(png: Buffer): Promise<Buffer> {
  const size = QUOTE_CONFIG.stickerSize;
  const fitted = await sharp(png)
    .resize(size, size, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png()
    .toBuffer();

  const qualities = [QUOTE_CONFIG.webpQuality, 75, 65, 50, 40];
  let last: Buffer | null = null;
  for (const quality of qualities) {
    last = await sharp(fitted)
      .webp({ quality, alphaQuality: 90, effort: 5, smartSubsample: true })
      .toBuffer();
    if (last.length <= QUOTE_CONFIG.stickerMaxBytes) return last;
  }

  // Lossless-ish alpha + low quality as the last resort.
  const fallback = await sharp(fitted)
    .webp({ quality: 30, alphaQuality: 60, effort: 6 })
    .toBuffer();
  if (fallback.length <= QUOTE_CONFIG.stickerMaxBytes) return fallback;
  throw new Error(`Quote sticker too large (${last?.length ?? 0} bytes)`);
}

