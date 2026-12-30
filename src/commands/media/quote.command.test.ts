import { describe, expect, mock, test } from "bun:test";
import type { proto } from "baileys";
import { QUOTE_NO_REPLY_TEXT } from "../../core/quote/quote.options";
import {
  STICKER_FAILED_TEXT,
  type StickerCommandDeps,
} from "./sticker.command";

// /sticker's media pipeline is mocked: only the routing is under test here.
// (Pure helpers re-implemented to keep the real module, and the WhatsApp
// socket it pulls in, out of this test.)
const createAndSendStickerFromMessage = mock(async () => true);
mock.module("./sticker.service", () => ({
  getImageMessage: (m: proto.IWebMessageInfo) =>
    m.message?.imageMessage ?? null,
  getVideoMessage: (m: proto.IWebMessageInfo) =>
    m.message?.videoMessage ?? null,
  getQuotedMediaStub: (m: proto.IWebMessageInfo) => {
    const ctx = m.message?.extendedTextMessage?.contextInfo;
    const q = ctx?.quotedMessage;
    if (!ctx?.stanzaId || !q || (!q.imageMessage && !q.videoMessage))
      return null;
    return { key: { id: ctx.stanzaId }, message: q };
  },
  createAndSendStickerFromMessage,
  createAndSendStickerFromSocialUrl: mock(async () => true),
  handlePendingStickerImage: mock(async () => false),
}));

const { QAliasCommand, QuoteCommand } = await import("./quote.command");
const { StickerCommand } = await import("./sticker.command");

const GROUP = "120363000000000001@g.us";
const USER = "573000000002@s.whatsapp.net";

function textReply(text: string): proto.IWebMessageInfo {
  return {
    key: { remoteJid: GROUP, id: "CMD", participant: USER },
    message: {
      extendedTextMessage: {
        text: "/q",
        contextInfo: {
          stanzaId: "Q1",
          participant: "573000000001@s.whatsapp.net",
          quotedMessage: { conversation: text },
        },
      },
    },
  };
}

function setup() {
  const run = mock(async () => "sent" as const);
  const sendText = mock(async () => {});
  return { run, sendText };
}

describe("QuoteCommand / QAliasCommand", () => {
  test("registered names", () => {
    expect(new QuoteCommand().command).toBe("/quote");
    expect(new QAliasCommand().command).toBe("/q");
  });

  test("/q replying to a message runs the quote with parsed options", async () => {
    const { run, sendText } = setup();
    const cmd = new QAliasCommand(run as never, sendText as never);
    await cmd.execute("/q light anonymous", GROUP, USER, textReply("hola"));
    expect(sendText).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
    const arg = (run.mock.calls[0] as unknown as [Record<string, any>])[0];
    expect(arg.chatJid).toBe(GROUP);
    expect(arg.options).toMatchObject({
      theme: "light",
      anonymous: true,
      output: "sticker",
    });
  });

  test("/quote without a reply explains how to use it", async () => {
    const { run, sendText } = setup();
    const cmd = new QuoteCommand(run as never, sendText as never);
    await cmd.execute("/quote", GROUP, USER, {
      key: { remoteJid: GROUP },
      message: { conversation: "/quote" },
    });
    expect(run).not.toHaveBeenCalled();
    expect(sendText).toHaveBeenCalledWith(GROUP, QUOTE_NO_REPLY_TEXT);
  });

  test("/q help points to /help quote", async () => {
    const { run, sendText } = setup();
    const cmd = new QAliasCommand(run as never, sendText as never);
    await cmd.execute("/q help", GROUP, USER, undefined);
    const [, text] = sendText.mock.calls[0] as unknown as [string, string];
    expect(text).toContain("/help quote");
    expect(run).not.toHaveBeenCalled();
  });

  test("invalid option shows the valid ones", async () => {
    const { run, sendText } = setup();
    const cmd = new QAliasCommand(run as never, sendText as never);
    await cmd.execute("/q purple", GROUP, USER, textReply("x"));
    expect(run).not.toHaveBeenCalled();
    const [, text] = sendText.mock.calls[0] as unknown as [string, string];
    expect(text).toContain("`purple`");
    expect(text).toContain("anonymous");
  });
});

describe("StickerCommand compatibility", () => {
  function stickerDeps() {
    const deps = {
      sendText: mock(async () => {}),
      createSticker: mock(async () => true),
      createSocialSticker: mock(async () => true),
      createQuote: mock(async () => "sent"),
      setPending: mock(() => {}),
    };
    return {
      deps,
      cmd: new StickerCommand(deps as unknown as StickerCommandDeps),
    };
  }

  test("image attached to /sticker → image sticker (unchanged)", async () => {
    const { deps, cmd } = stickerDeps();
    await cmd.execute("/sticker", GROUP, USER, {
      key: { remoteJid: GROUP, id: "1" },
      message: { imageMessage: { caption: "/sticker" } },
    });
    expect(deps.createSticker).toHaveBeenCalledTimes(1);
    expect(deps.createQuote).not.toHaveBeenCalled();
  });

  test("reply to an image or video → media sticker (unchanged)", async () => {
    for (const quoted of [{ imageMessage: {} }, { videoMessage: {} }]) {
      const { deps, cmd } = stickerDeps();
      await cmd.execute("/sticker", GROUP, USER, {
        key: { remoteJid: GROUP, id: "1" },
        message: {
          extendedTextMessage: {
            text: "/sticker",
            contextInfo: {
              stanzaId: "Q",
              participant: USER,
              quotedMessage: quoted,
            },
          },
        },
      });
      expect(deps.createSticker).toHaveBeenCalledTimes(1);
      expect(deps.createQuote).not.toHaveBeenCalled();
    }
  });

  test("reply to a text → Quote Sticker with default options", async () => {
    const { deps, cmd } = stickerDeps();
    await cmd.execute("/sticker", GROUP, USER, textReply("frase célebre"));
    expect(deps.createQuote).toHaveBeenCalledTimes(1);
    const arg = (
      deps.createQuote.mock.calls[0] as unknown as [Record<string, any>]
    )[0];
    expect(arg.options).toMatchObject({
      theme: "dark",
      output: "sticker",
      anonymous: false,
    });
    expect(deps.createSticker).not.toHaveBeenCalled();
    expect(deps.createSocialSticker).not.toHaveBeenCalled();
    expect(deps.setPending).not.toHaveBeenCalled();
  });

  test("reply to an Instagram/Facebook/YouTube/TikTok link → social sticker, not quote", async () => {
    const cases = [
      [
        "miren https://www.instagram.com/reel/abc123/",
        "www.instagram.com",
        "instagram.com/reel/abc123",
      ],
      ["https://youtu.be/abc123xyz01", "youtu.be", "youtu.be/abc123xyz01"],
      [
        "https://www.tiktok.com/@user/video/123",
        "www.tiktok.com",
        "tiktok.com/@user/video/123",
      ],
    ] as const;
    for (const [text, host, fragment] of cases) {
      const { deps, cmd } = stickerDeps();
      await cmd.execute("/sticker", GROUP, USER, textReply(text));
      expect(deps.createSocialSticker).toHaveBeenCalledTimes(1);
      const arg = (
        deps.createSocialSticker.mock.calls[0] as unknown as [
          Record<string, any>,
        ]
      )[0];
      expect(arg.host).toBe(host);
      expect(arg.url).toContain(fragment);
      expect(deps.createQuote).not.toHaveBeenCalled();
      expect(deps.createSticker).not.toHaveBeenCalled();
    }
  });

  test("failed social download does not fall back to a quote sticker", async () => {
    const { deps, cmd } = stickerDeps();
    deps.createSocialSticker.mockResolvedValue(false);
    await cmd.execute(
      "/sticker",
      GROUP,
      USER,
      textReply("https://fb.watch/abcd/"),
    );
    expect(deps.createSocialSticker).toHaveBeenCalledTimes(1);
    expect(deps.createQuote).not.toHaveBeenCalled();
  });

  test("unexpected sticker failure tells the chat", async () => {
    const { deps, cmd } = stickerDeps();
    deps.createSocialSticker.mockRejectedValue(new Error("boom"));
    await cmd.execute(
      "/sticker",
      GROUP,
      USER,
      textReply("https://www.instagram.com/reel/abc123/"),
    );
    expect(deps.sendText).toHaveBeenCalledWith(GROUP, STICKER_FAILED_TEXT);
    expect(deps.createQuote).not.toHaveBeenCalled();
  });

  test("/sticker with a link in the same message → social sticker", async () => {
    const { deps, cmd } = stickerDeps();
    await cmd.execute(
      "/sticker https://www.youtube.com/shorts/abc123/",
      GROUP,
      USER,
      {
        key: { remoteJid: GROUP, id: "1" },
        message: {
          conversation: "/sticker https://www.youtube.com/shorts/abc123/",
        },
      },
    );
    expect(deps.createSocialSticker).toHaveBeenCalledTimes(1);
    const arg = (
      deps.createSocialSticker.mock.calls[0] as unknown as [Record<string, any>]
    )[0];
    expect(arg.host).toBe("www.youtube.com");
    expect(arg.url).toContain("youtube.com/shorts/abc123");
    expect(deps.createQuote).not.toHaveBeenCalled();
    expect(deps.setPending).not.toHaveBeenCalled();
  });

  test("no compatible content → asks for media (unchanged)", async () => {
    const { deps, cmd } = stickerDeps();
    await cmd.execute("/sticker", GROUP, USER, {
      key: { remoteJid: GROUP, id: "1" },
      message: { conversation: "/sticker" },
    });
    expect(deps.setPending).toHaveBeenCalledWith(GROUP, USER);
    expect(deps.sendText).toHaveBeenCalledTimes(1);
    expect(deps.createQuote).not.toHaveBeenCalled();
  });

  test("reply to a sticker (not quotable) → asks for media", async () => {
    const { deps, cmd } = stickerDeps();
    await cmd.execute("/sticker", GROUP, USER, {
      key: { remoteJid: GROUP, id: "1" },
      message: {
        extendedTextMessage: {
          text: "/sticker",
          contextInfo: { stanzaId: "Q", quotedMessage: { stickerMessage: {} } },
        },
      },
    });
    expect(deps.createQuote).not.toHaveBeenCalled();
    expect(deps.setPending).toHaveBeenCalled();
  });

  test("outside a group it only explains (unchanged)", async () => {
    const { deps, cmd } = stickerDeps();
    await cmd.execute("/sticker", USER, USER, textReply("x"));
    expect(deps.sendText).toHaveBeenCalledTimes(1);
    expect(deps.createQuote).not.toHaveBeenCalled();
  });
});
