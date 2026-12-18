import { describe, expect, test } from "bun:test";
import sharp from "sharp";
import { imageToStickerWebp, STICKER_MAX_BYTES } from "./sticker.convert";

describe("imageToStickerWebp", () => {
  test("converts a PNG into a WebP buffer within 512px", async () => {
    const png = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: { r: 20, g: 120, b: 200 },
      },
    })
      .png()
      .toBuffer();

    const webp = await imageToStickerWebp(png);
    const meta = await sharp(webp).metadata();

    expect(meta.format).toBe("webp");
    expect(meta.width ?? 0).toBeLessThanOrEqual(512);
    expect(meta.height ?? 0).toBeLessThanOrEqual(512);
  });

  test("rejects oversized buffers", async () => {
    const huge = Buffer.alloc(STICKER_MAX_BYTES + 1);
    await expect(imageToStickerWebp(huge)).rejects.toThrow(/too large/i);
  });
});
