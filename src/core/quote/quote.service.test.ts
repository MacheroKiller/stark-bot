import { describe, expect, mock, test } from "bun:test";
import type { proto } from "baileys";
import { QUOTE_CONFIG } from "./quote.config";
import {
  QUOTE_BUSY_TEXT,
  QUOTE_EMPTY_TEXT,
  QUOTE_HELP_TEXT,
  QUOTE_NO_REPLY_TEXT,
  QUOTE_RENDER_ERROR_TEXT,
  defaultQuoteOptions,
} from "./quote.options";
import { renderQuotePng } from "./quote.renderer";
import { createAndSendQuote, type QuoteServiceDeps } from "./quote.service";
import { quotePngToStickerWebp } from "./quote.sticker";
import type { QuoteExtractorDeps } from "./quote.extractor";

const CHAT = "120363000000000001@g.us";

const extractor: QuoteExtractorDeps = {
  botJids: () => [],
  botName: () => undefined,
  lookupName: () => "Persona",
  lookupUsername: () => undefined,
  groupUsername: async () => undefined,
  pnForLid: async () => null,
  lookupMessage: () => undefined,
  getAvatar: async () => undefined,
  downloadImage: async () => Buffer.alloc(0),
};

function replyTo(quoted: proto.IMessage): proto.IWebMessageInfo {
  return {
    key: {
      remoteJid: CHAT,
      id: "CMD",
      participant: "573000000002@s.whatsapp.net",
    },
    message: {
      extendedTextMessage: {
        text: "/q",
        contextInfo: {
          stanzaId: "Q1",
          participant: "573000000001@s.whatsapp.net",
          quotedMessage: quoted,
        },
      },
    },
  };
}

function makeDeps(over: Partial<QuoteServiceDeps> = {}) {
  const sendSticker = mock(async (_c: string, _b: Buffer, _q: unknown) => {});
  const sendImage = mock(async (_c: string, _b: Buffer, _q: unknown) => {});
  const sendText = mock(async (_c: string, _t: string, _q?: unknown) => {});
  const deps: QuoteServiceDeps = {
    extractor,
    render: renderQuotePng,
    toSticker: quotePngToStickerWebp,
    sendSticker,
    sendImage,
    sendText,
    ...over,
  };
  return { deps, sendSticker, sendImage, sendText };
}

describe("createAndSendQuote", () => {
  test("sends a WebP sticker by default", async () => {
    const { deps, sendSticker, sendText } = makeDeps();
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: replyTo({ conversation: "hola mundo" }),
      options: defaultQuoteOptions(),
      deps,
    });
    expect(outcome).toBe("sent");
    expect(sendText).not.toHaveBeenCalled();
    const webp = sendSticker.mock.calls[0]![1];
    expect(webp.subarray(8, 12).toString()).toBe("WEBP");
    expect(webp.length).toBeLessThanOrEqual(QUOTE_CONFIG.stickerMaxBytes);
  });

  test("`image` option sends a PNG instead", async () => {
    const { deps, sendImage, sendSticker } = makeDeps();
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: replyTo({ conversation: "hola" }),
      options: { ...defaultQuoteOptions(), output: "image", theme: "light" },
      deps,
    });
    expect(outcome).toBe("sent");
    expect(sendSticker).not.toHaveBeenCalled();
    const png = sendImage.mock.calls[0]![1];
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });

  test("help", async () => {
    const { deps, sendText } = makeDeps();
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: replyTo({ conversation: "x" }),
      options: { ...defaultQuoteOptions(), help: true },
      deps,
    });
    expect(outcome).toBe("help");
    expect(sendText.mock.calls[0]![1]).toBe(QUOTE_HELP_TEXT);
  });

  test("not a reply → usage hint", async () => {
    const { deps, sendText } = makeDeps();
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: { key: { remoteJid: CHAT }, message: { conversation: "/q" } },
      options: defaultQuoteOptions(),
      deps,
    });
    expect(outcome).toBe("no-quote");
    expect(sendText.mock.calls[0]![1]).toBe(QUOTE_NO_REPLY_TEXT);
  });

  test("unsupported content → explanation", async () => {
    const { deps, sendText } = makeDeps();
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: replyTo({ stickerMessage: {} }),
      options: defaultQuoteOptions(),
      deps,
    });
    expect(outcome).toBe("empty");
    expect(sendText.mock.calls[0]![1]).toBe(QUOTE_EMPTY_TEXT);
  });

  test("render failure answers without internal details", async () => {
    const { deps, sendText, sendSticker } = makeDeps({
      render: async () => {
        throw new Error("native crash at 0xdeadbeef");
      },
    });
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: replyTo({ conversation: "x" }),
      options: defaultQuoteOptions(),
      deps,
    });
    expect(outcome).toBe("render-error");
    expect(sendSticker).not.toHaveBeenCalled();
    expect(sendText.mock.calls[0]![1]).toBe(QUOTE_RENDER_ERROR_TEXT);
    expect(sendText.mock.calls[0]![1]).not.toContain("deadbeef");
  });

  test("send failure is contained", async () => {
    const { deps, sendText } = makeDeps({
      sendSticker: async () => {
        throw new Error("socket closed");
      },
    });
    const outcome = await createAndSendQuote({
      chatJid: CHAT,
      msg: replyTo({ conversation: "x" }),
      options: defaultQuoteOptions(),
      deps,
    });
    expect(outcome).toBe("send-error");
    expect(sendText.mock.calls[0]![1]).toBe(QUOTE_RENDER_ERROR_TEXT);
  });

  test("concurrent requests: all succeed, never more than the cap at once", async () => {
    let active = 0;
    let peak = 0;
    const { deps, sendSticker } = makeDeps({
      render: async (message, opts) => {
        active++;
        peak = Math.max(peak, active);
        try {
          await new Promise((r) => setTimeout(r, 15));
          return await renderQuotePng(message, opts);
        } finally {
          active--;
        }
      },
    });
    const outcomes = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        createAndSendQuote({
          chatJid: CHAT,
          msg: replyTo({ conversation: `mensaje ${i}` }),
          options: defaultQuoteOptions(),
          deps,
        }),
      ),
    );
    expect(outcomes.every((o) => o === "sent")).toBe(true);
    expect(sendSticker).toHaveBeenCalledTimes(8);
    expect(peak).toBeLessThanOrEqual(QUOTE_CONFIG.maxConcurrentRenders);
  });

  test("too many waiting requests → busy", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { deps, sendText } = makeDeps({
      render: async () => {
        await gate;
        return Buffer.from("png");
      },
      toSticker: async (b) => b,
    });
    const total =
      QUOTE_CONFIG.maxConcurrentRenders + QUOTE_CONFIG.maxQueuedRenders + 1;
    const all = Array.from({ length: total }, () =>
      createAndSendQuote({
        chatJid: CHAT,
        msg: replyTo({ conversation: "x" }),
        options: defaultQuoteOptions(),
        deps,
      }),
    );
    await new Promise((r) => setTimeout(r, 10));
    release();
    const outcomes = await Promise.all(all);
    expect(outcomes.filter((o) => o === "busy")).toHaveLength(1);
    expect(sendText.mock.calls.some((c) => c[1] === QUOTE_BUSY_TEXT)).toBe(
      true,
    );
  });
});
