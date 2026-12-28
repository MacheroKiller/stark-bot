import { describe, expect, test } from "bun:test";
import sharp from "sharp";
import { QUOTE_CONFIG } from "./quote.config";
import { formatQuoteTime, renderQuotePng } from "./quote.renderer";
import { quotePngToStickerWebp } from "./quote.sticker";
import { QUOTE_THEMES } from "./quote.themes";
import type { QuoteMessage, QuoteRenderOptions } from "./quote.types";

const DARK: QuoteRenderOptions = { theme: "dark", includeReply: false };
const LIGHT: QuoteRenderOptions = { theme: "light", includeReply: false };

const message = (over: Partial<QuoteMessage> = {}): QuoteMessage => ({
  id: "TEST",
  author: {
    id: "573000000001@s.whatsapp.net",
    displayName: "Persona Ficticia",
  },
  text: "Mensaje de prueba",
  type: "text",
  timestamp: new Date(Date.UTC(2026, 0, 1, 19, 32)),
  ...over,
});

async function solidPng(w: number, h: number, rgb = { r: 40, g: 160, b: 90 }) {
  return sharp({
    create: { width: w, height: h, channels: 3, background: rgb },
  })
    .png()
    .toBuffer();
}

async function info(png: Buffer) {
  const img = sharp(png).ensureAlpha();
  const meta = await img.metadata();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const px = (x: number, y: number) => {
    const i = (y * info.width + x) * 4;
    return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]!, a: data[i + 3]! };
  };
  return { meta, width: info.width, height: info.height, px };
}

function hex(p: { r: number; g: number; b: number }) {
  return `#${[p.r, p.g, p.b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

describe("renderQuotePng", () => {
  test("produces a PNG with a transparent outer background", async () => {
    const png = await renderQuotePng(message(), DARK);
    const { meta, px, width, height } = await info(png);
    expect(meta.format).toBe("png");
    expect(px(0, 0).a).toBe(0);
    expect(px(width - 1, height - 1).a).toBe(0);
    expect(px(width - 1, 0).a).toBe(0);
  });

  test("dark and light themes paint their bubble colour", async () => {
    for (const [opts, theme] of [
      [DARK, QUOTE_THEMES.dark],
      [LIGHT, QUOTE_THEMES.light],
    ] as const) {
      const png = await renderQuotePng(message({ text: "x" }), opts);
      const { px, width, height } = await info(png);
      // Inside the bubble, right edge area, below the name row: plain bubble.
      const p = px(
        width - 4 * QUOTE_CONFIG.renderScale - 12,
        Math.floor(height / 2) + 6,
      );
      expect(hex(p)).toBe(theme.bubble);
    }
  });

  test("bubble grows with the content", async () => {
    const short = await info(
      await renderQuotePng(message({ text: "hola" }), DARK),
    );
    const long = await info(
      await renderQuotePng(message({ text: "palabra ".repeat(60) }), DARK),
    );
    expect(long.width).toBeGreaterThan(short.width);
    expect(long.height).toBeGreaterThan(short.height);
  });

  test("huge messages stay bounded (truncated)", async () => {
    const huge = await info(
      await renderQuotePng(message({ text: "texto ".repeat(5000) }), DARK),
    );
    expect(huge.height).toBeLessThanOrEqual(
      (QUOTE_CONFIG.maxCanvasHeight + 20) * QUOTE_CONFIG.renderScale,
    );
  });

  test("missing avatar, time and name still render", async () => {
    const png = await renderQuotePng(
      message({
        author: { id: "unknown", displayName: "" },
        timestamp: undefined,
      }),
      DARK,
    );
    expect((await info(png)).width).toBeGreaterThan(0);
  });

  test("an invalid avatar falls back to the default one", async () => {
    const png = await renderQuotePng(
      message({
        author: {
          id: "a",
          displayName: "A",
          avatar: Buffer.from("not an image"),
        },
      }),
      DARK,
    );
    expect(png.length).toBeGreaterThan(0);
  });

  test("a real avatar is drawn inside the circle", async () => {
    const avatar = await solidPng(64, 64, { r: 255, g: 0, b: 0 });
    const png = await renderQuotePng(
      message({ author: { id: "a", displayName: "A", avatar } }),
      DARK,
    );
    const { px } = await info(png);
    const s = QUOTE_CONFIG.renderScale;
    // Avatar centre: margin 4 + radius 18.
    expect(hex(px(22 * s, 22 * s))).toBe("#FF0000");
  });

  test("@username is drawn next to the name (wider name row), never when anonymous", async () => {
    const plain = await info(
      await renderQuotePng(message({ text: "x" }), DARK),
    );
    const withUser = await info(
      await renderQuotePng(
        message({
          text: "x",
          author: {
            id: "a",
            displayName: "Persona Ficticia",
            username: "persona_ficticia",
          },
        }),
        DARK,
      ),
    );
    expect(withUser.width).toBeGreaterThan(plain.width);
    const anon = await info(
      await renderQuotePng(
        message({
          text: "x",
          author: {
            id: "anonymous",
            displayName: "Persona Ficticia",
            username: "persona_ficticia",
            anonymous: true,
          },
        }),
        DARK,
      ),
    );
    expect(anon.width).toBe(plain.width);
  });

  test("anonymous mode never draws the avatar", async () => {
    const avatar = await solidPng(64, 64, { r: 255, g: 0, b: 0 });
    const png = await renderQuotePng(
      message({
        author: {
          id: "anonymous",
          displayName: "Anónimo",
          avatar,
          anonymous: true,
        },
      }),
      DARK,
    );
    const { px } = await info(png);
    const s = QUOTE_CONFIG.renderScale;
    expect(hex(px(22 * s, 22 * s))).not.toBe("#FF0000");
  });

  test("the inner reply makes the bubble taller only with includeReply", async () => {
    const withQuote = message({
      quotedMessage: message({ id: "Q", text: "¿Ya terminaste?" }),
    });
    const off = await info(await renderQuotePng(withQuote, DARK));
    const on = await info(
      await renderQuotePng(withQuote, { ...DARK, includeReply: true }),
    );
    expect(on.height).toBeGreaterThan(off.height);
  });

  test("image messages keep the picture and caption", async () => {
    const photo = await solidPng(800, 400);
    const plain = await info(
      await renderQuotePng(message({ text: "hola" }), DARK),
    );
    const withImage = await info(
      await renderQuotePng(
        message({
          type: "image",
          text: "caption",
          attachment: { type: "image", data: photo },
        }),
        DARK,
      ),
    );
    expect(withImage.height).toBeGreaterThan(plain.height + 100);
  });

  test("an image without caption renders", async () => {
    const photo = await solidPng(300, 600);
    const png = await renderQuotePng(
      message({
        type: "image",
        text: "",
        attachment: { type: "image", data: photo },
      }),
      DARK,
    );
    expect((await info(png)).height).toBeGreaterThan(100);
  });

  test("the sticker replied to is drawn inside the reply block", async () => {
    const red = await sharp({
      create: { width: 64, height: 64, channels: 4, background: "#ff0000" },
    })
      .webp({ lossless: true })
      .toBuffer();
    const message: QuoteMessage = {
      id: "1",
      author: { id: "a", displayName: "Ana" },
      text: "jajaja",
      type: "text",
      quotedMessage: {
        id: "2",
        author: { id: "b", displayName: "Beto" },
        text: "",
        type: "sticker",
        attachment: { type: "sticker", data: red },
      },
    };
    const png = await renderQuotePng(message, {
      theme: "dark",
      includeReply: true,
    });
    const { data, info } = await sharp(png)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let redPixels = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      if (data[i]! > 250 && data[i + 1]! < 5 && data[i + 2]! < 5) redPixels++;
    }
    const side = 96 * QUOTE_CONFIG.renderScale;
    expect(redPixels).toBeGreaterThan(side * side * 0.95);
  });

  test("emojis, unicode and formatting render without throwing", async () => {
    const png = await renderQuotePng(
      message({
        text:
          "*negrita* _cursiva_ ~tachado~ ```mono``` 👨‍👩‍👧‍👦🇨🇴👍🏽 Ελληνικά Русский https://example.com/" +
          "a".repeat(200),
        mentions: [{ user: "573000000002", displayName: "Otra" }],
      }),
      LIGHT,
    );
    expect(png.length).toBeGreaterThan(0);
  });
});

describe("formatQuoteTime", () => {
  test("formats in the bot time zone, 24h", () => {
    expect(formatQuoteTime(new Date(Date.UTC(2026, 0, 1, 19, 32)))).toBe(
      "14:32",
    );
  });

  test("unknown or invalid dates give no time", () => {
    expect(formatQuoteTime(undefined)).toBeNull();
    expect(formatQuoteTime(new Date("nope"))).toBeNull();
  });
});

describe("quotePngToStickerWebp", () => {
  test("512×512 WebP with alpha, under the WhatsApp size limit", async () => {
    const png = await renderQuotePng(
      message({ text: "hola ".repeat(80) }),
      DARK,
    );
    const webp = await quotePngToStickerWebp(png);
    const { meta, px } = await info(webp);
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(512);
    expect(meta.height).toBe(512);
    expect(meta.hasAlpha).toBe(true);
    expect(webp.length).toBeLessThanOrEqual(QUOTE_CONFIG.stickerMaxBytes);
    expect(px(0, 0).a).toBe(0);
  });

  test("keeps the aspect ratio (transparent padding, no stretching)", async () => {
    const wide = await sharp({
      create: {
        width: 1000,
        height: 250,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const { px } = await info(await quotePngToStickerWebp(wide));
    expect(px(256, 10).a).toBe(0); // padding above
    expect(px(256, 256).a).toBeGreaterThan(200); // content in the middle
  });

  test("noisy content is compressed until it fits", async () => {
    const noise = Buffer.alloc(512 * 512 * 4);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
    const png = await sharp(noise, {
      raw: { width: 512, height: 512, channels: 4 },
    })
      .png()
      .toBuffer();
    const webp = await quotePngToStickerWebp(png);
    expect(webp.length).toBeLessThanOrEqual(QUOTE_CONFIG.stickerMaxBytes);
  }, 15_000);
});
