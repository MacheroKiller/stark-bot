import { describe, expect, mock, test } from "bun:test";
import type { proto } from "baileys";
import {
  cleanUsername,
  extractQuotedMessage,
  getReplyContext,
  isQuotableContent,
  resolveAuthorName,
  type QuoteExtractorDeps,
} from "./quote.extractor";

// Fictitious identities only.
const GROUP = "120363000000000001@g.us";
const AUTHOR = "573000000001@s.whatsapp.net";
const AUTHOR_LID = "111111111111111@lid";
const REQUESTER = "573000000002@s.whatsapp.net";
const BOT = "573000000099@s.whatsapp.net";

function deps(over: Partial<QuoteExtractorDeps> = {}): QuoteExtractorDeps {
  return {
    botJids: () => [BOT, "999999999999999@lid"],
    botName: () => "Stark",
    lookupName: (jid) =>
      (
        ({ [AUTHOR]: "Carlos", [REQUESTER]: "Requester" }) as Record<
          string,
          string
        >
      )[jid],
    lookupUsername: () => undefined,
    groupUsername: async () => undefined,
    pnForLid: async () => null,
    lookupMessage: () => undefined,
    getAvatar: async () => undefined,
    downloadImage: async () => {
      throw new Error("no media in tests");
    },
    ...over,
  };
}

function reply(
  quoted: proto.IMessage,
  ctx: Partial<proto.IContextInfo> = {},
  over: Partial<proto.IWebMessageInfo> = {},
): proto.IWebMessageInfo {
  return {
    key: { remoteJid: GROUP, id: "CMD", participant: REQUESTER },
    pushName: "Requester",
    message: {
      extendedTextMessage: {
        text: "/q",
        contextInfo: {
          stanzaId: "QUOTED1",
          participant: AUTHOR,
          quotedMessage: quoted,
          ...ctx,
        },
      },
    },
    ...over,
  };
}

const OPTS = { anonymous: false, includeReply: false };

describe("getReplyContext / isQuotableContent", () => {
  test("no reply → undefined", () => {
    expect(
      getReplyContext({ key: {}, message: { conversation: "/q" } }),
    ).toBeUndefined();
  });

  test("reply found on text and image commands", () => {
    expect(getReplyContext(reply({ conversation: "hola" }))).toBeDefined();
    const img: proto.IWebMessageInfo = {
      key: {},
      message: {
        imageMessage: {
          caption: "/q",
          contextInfo: { quotedMessage: { conversation: "x" } },
        },
      },
    };
    expect(getReplyContext(img)).toBeDefined();
  });

  test("quotable content", () => {
    expect(isQuotableContent({ conversation: "hola" })).toBe(true);
    expect(isQuotableContent({ imageMessage: {} })).toBe(true);
    expect(isQuotableContent({ conversation: "   " })).toBe(false);
    expect(isQuotableContent({ stickerMessage: {} })).toBe(false);
    expect(isQuotableContent({ imageMessage: { viewOnce: true } })).toBe(false);
    expect(isQuotableContent(null)).toBe(false);
  });
});

describe("extractQuotedMessage", () => {
  test("uses the original author, not the requester", async () => {
    const r = await extractQuotedMessage(
      reply({ conversation: "Yo nunca cometo errores" }),
      deps(),
      OPTS,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.message.author.displayName).toBe("Carlos");
    expect(r.message.author.id).toBe(AUTHOR);
    expect(r.message.text).toBe("Yo nunca cometo errores");
    expect(r.message.id).toBe("QUOTED1");
  });

  test("not a reply → no-quote", async () => {
    const r = await extractQuotedMessage(
      { key: { remoteJid: GROUP }, message: { conversation: "/q" } },
      deps(),
      OPTS,
    );
    expect(r).toEqual({ ok: false, reason: "no-quote" });
  });

  test("empty or unsupported content", async () => {
    expect(
      await extractQuotedMessage(reply({ conversation: "  " }), deps(), OPTS),
    ).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(
      await extractQuotedMessage(reply({ stickerMessage: {} }), deps(), OPTS),
    ).toEqual({
      ok: false,
      reason: "empty",
    });
  });

  test("view-once content is never quoted", async () => {
    const r = await extractQuotedMessage(
      reply({
        viewOnceMessageV2: {
          message: { imageMessage: { caption: "secreto" } },
        },
      }),
      deps(),
      OPTS,
    );
    expect(r).toEqual({ ok: false, reason: "unsupported" });
  });

  test("unwraps ephemeral messages", async () => {
    const r = await extractQuotedMessage(
      reply({
        ephemeralMessage: {
          message: { extendedTextMessage: { text: "efímero" } },
        },
      }),
      deps(),
      OPTS,
    );
    expect(r.ok && r.message.text).toBe("efímero");
  });

  test("timestamp comes from the message cache, never from now", async () => {
    const ts = Date.UTC(2026, 0, 1, 12, 0);
    const withTs = await extractQuotedMessage(
      reply({ conversation: "x" }),
      deps({
        lookupMessage: (chat, id) =>
          chat === GROUP && id === "QUOTED1" ? { timestamp: ts } : undefined,
      }),
      OPTS,
    );
    expect(withTs.ok && withTs.message.timestamp?.getTime()).toBe(ts);

    const without = await extractQuotedMessage(
      reply({ conversation: "x" }),
      deps(),
      OPTS,
    );
    expect(without.ok && without.message.timestamp).toBeUndefined();
  });

  test("avatar is fetched for the author; a failure is ignored", async () => {
    const getAvatar = mock(async () => Buffer.from("img"));
    const r = await extractQuotedMessage(
      reply({ conversation: "x" }),
      deps({ getAvatar }),
      OPTS,
    );
    expect(getAvatar).toHaveBeenCalledWith(AUTHOR);
    expect(r.ok && r.message.author.avatar?.toString()).toBe("img");

    const failing = await extractQuotedMessage(
      reply({ conversation: "x" }),
      deps({ getAvatar: async () => Promise.reject(new Error("401")) }),
      OPTS,
    );
    expect(failing.ok && failing.message.author.avatar).toBeUndefined();
  });

  test("anonymous mode hides the author and never fetches the avatar", async () => {
    const getAvatar = mock(async () => Buffer.from("img"));
    const r = await extractQuotedMessage(
      reply({ conversation: "x" }),
      deps({ getAvatar }),
      {
        anonymous: true,
        includeReply: false,
      },
    );
    expect(getAvatar).not.toHaveBeenCalled();
    expect(r.ok && r.message.author).toEqual({
      id: "anonymous",
      displayName: "Anónimo",
      anonymous: true,
    });
    expect(r.ok && r.message.text).toBe("x");
  });

  test("mentions are resolved to names", async () => {
    const r = await extractQuotedMessage(
      reply({
        extendedTextMessage: {
          text: "hola @573000000002",
          contextInfo: { mentionedJid: [REQUESTER] },
        },
      }),
      deps(),
      OPTS,
    );
    expect(r.ok && r.message.mentions).toEqual([
      { user: "573000000002", displayName: "Requester" },
    ]);
  });

  test("image with caption: downloads the image", async () => {
    const downloadImage = mock(async () => Buffer.from("jpeg"));
    const r = await extractQuotedMessage(
      reply({ imageMessage: { caption: "paisaje", fileLength: 1000 } }),
      deps({ downloadImage }),
      OPTS,
    );
    expect(r.ok && r.message.type).toBe("image");
    expect(r.ok && r.message.attachment?.data.toString()).toBe("jpeg");
    expect(r.ok && r.message.text).toBe("paisaje");
  });

  test("image download failure falls back to the caption", async () => {
    const r = await extractQuotedMessage(
      reply({ imageMessage: { caption: "solo texto" } }),
      deps(),
      OPTS,
    );
    expect(r.ok && r.message.type).toBe("text");
    expect(r.ok && r.message.attachment).toBeUndefined();
    expect(r.ok && r.message.text).toBe("solo texto");
  });

  test("image without caption whose download fails uses the inline thumbnail", async () => {
    const r = await extractQuotedMessage(
      reply({ imageMessage: { jpegThumbnail: new Uint8Array([1, 2, 3]) } }),
      deps(),
      OPTS,
    );
    expect(r.ok && r.message.attachment?.data.length).toBe(3);
  });

  test("oversized images are not downloaded", async () => {
    const downloadImage = mock(async () => Buffer.from("x"));
    await extractQuotedMessage(
      reply({ imageMessage: { caption: "big", fileLength: 50 * 1024 * 1024 } }),
      deps({ downloadImage }),
      OPTS,
    );
    expect(downloadImage).not.toHaveBeenCalled();
  });

  test("reply option: nested quote from the quoted message itself", async () => {
    const quoted: proto.IMessage = {
      extendedTextMessage: {
        text: "Apenas estoy empezando",
        contextInfo: {
          stanzaId: "OLDER",
          participant: REQUESTER,
          quotedMessage: { conversation: "¿Ya terminaste?" },
        },
      },
    };
    const off = await extractQuotedMessage(reply(quoted), deps(), OPTS);
    expect(off.ok && off.message.quotedMessage).toBeUndefined();

    const on = await extractQuotedMessage(reply(quoted), deps(), {
      ...OPTS,
      includeReply: true,
    });
    expect(on.ok && on.message.quotedMessage?.text).toBe("¿Ya terminaste?");
    expect(on.ok && on.message.quotedMessage?.author.displayName).toBe(
      "Requester",
    );
    // Depth limit: the nested quote never carries another one.
    expect(on.ok && on.message.quotedMessage?.quotedMessage).toBeUndefined();
  });

  test("reply option: nested quote from the live message cache", async () => {
    const on = await extractQuotedMessage(
      reply({ conversation: "respuesta" }),
      deps({
        lookupMessage: () => ({
          replyTo: {
            participant: REQUESTER,
            preview: "pregunta",
            isImage: false,
          },
        }),
      }),
      { ...OPTS, includeReply: true },
    );
    expect(on.ok && on.message.quotedMessage?.text).toBe("pregunta");
  });

  test("reply option: the sticker it replied to is shown (inner quote or cache)", async () => {
    const sticker = { directPath: "/v/x", mimetype: "image/webp" };
    const downloadImage = mock(async (_stub: unknown) => Buffer.from("webp"));
    const inner = await extractQuotedMessage(
      reply({
        extendedTextMessage: {
          text: "jajaja",
          contextInfo: {
            stanzaId: "S1",
            participant: REQUESTER,
            quotedMessage: { stickerMessage: sticker },
          },
        },
      }),
      deps({ downloadImage }),
      { ...OPTS, includeReply: true },
    );
    const cached = await extractQuotedMessage(
      reply({ conversation: "jajaja" }),
      deps({
        downloadImage,
        lookupMessage: () => ({
          replyTo: {
            id: "S1",
            participant: REQUESTER,
            preview: "",
            isImage: false,
            sticker,
          },
        }),
      }),
      { ...OPTS, includeReply: true },
    );

    for (const r of [inner, cached]) {
      expect(r.ok && r.message.quotedMessage).toMatchObject({
        type: "sticker",
        author: { displayName: "Requester" },
        attachment: { type: "sticker", data: Buffer.from("webp") },
      });
    }
    expect(downloadImage.mock.calls[1]![0]).toMatchObject({
      key: { id: "S1", participant: REQUESTER },
      message: { stickerMessage: sticker },
    });
  });

  test("reply option: the photo it replied to is downloaded, else its thumbnail", async () => {
    const image = { directPath: "/v/p" };
    const cached = await extractQuotedMessage(
      reply({ conversation: "Xd" }),
      deps({
        downloadImage: async () => Buffer.from("jpeg"),
        lookupMessage: () => ({
          replyTo: { id: "P1", preview: "", isImage: true, image },
        }),
      }),
      { ...OPTS, includeReply: true },
    );
    expect(cached.ok && cached.message.quotedMessage).toMatchObject({
      type: "image",
      attachment: { type: "image", data: Buffer.from("jpeg") },
    });

    const expired = await extractQuotedMessage(
      reply({
        extendedTextMessage: {
          text: "Xd",
          contextInfo: {
            quotedMessage: {
              imageMessage: { jpegThumbnail: Buffer.from("thumb") },
            },
          },
        },
      }),
      deps(),
      { ...OPTS, includeReply: true },
    );
    expect(expired.ok && expired.message.quotedMessage?.attachment).toEqual({
      type: "image",
      data: Buffer.from("thumb"),
    });
  });

  test("a sticker that can't be downloaded still shows its reply block", async () => {
    const r = await extractQuotedMessage(
      reply({ conversation: "jajaja" }),
      deps({
        lookupMessage: () => ({
          replyTo: { preview: "", isImage: false, sticker: {} },
        }),
      }),
      { ...OPTS, includeReply: true },
    );
    expect(r.ok && r.message.quotedMessage?.type).toBe("sticker");
    expect(r.ok && r.message.quotedMessage?.attachment).toBeUndefined();
  });

  test("quoting a sticker keeps the message it replied to", async () => {
    const r = await extractQuotedMessage(
      reply({
        stickerMessage: {
          contextInfo: {
            participant: REQUESTER,
            quotedMessage: { conversation: "¿vienen?" },
          },
        },
      }),
      deps({ downloadImage: async () => Buffer.from("webp") }),
      { ...OPTS, includeReply: true },
    );
    expect(r.ok && r.message).toMatchObject({
      type: "sticker",
      text: "",
      attachment: { type: "sticker" },
      quotedMessage: { text: "¿vienen?" },
    });
  });

  test("vector stickers are not downloaded", async () => {
    const downloadImage = mock(async () => Buffer.from("x"));
    const r = await extractQuotedMessage(
      reply({ stickerMessage: { isLottie: true } }),
      deps({ downloadImage }),
      OPTS,
    );
    expect(r).toEqual({ ok: false, reason: "empty" });
    expect(downloadImage).not.toHaveBeenCalled();
  });

  test("reply option without data renders the main message only", async () => {
    const r = await extractQuotedMessage(
      reply({ conversation: "solo" }),
      deps(),
      {
        ...OPTS,
        includeReply: true,
      },
    );
    expect(r.ok && r.message.quotedMessage).toBeUndefined();
  });

  test("DM without participant: author is the other side of the chat", async () => {
    const dm = reply(
      { conversation: "hola" },
      { participant: undefined },
      { key: { remoteJid: AUTHOR, id: "CMD" } },
    );
    const r = await extractQuotedMessage(dm, deps(), OPTS);
    expect(r.ok && r.message.author.displayName).toBe("Carlos");
  });
});

describe("resolveAuthorName", () => {
  test("bot's own messages use the bot name (JID or LID, any device)", async () => {
    expect(
      (await resolveAuthorName("573000000099:3@s.whatsapp.net", deps())).name,
    ).toBe("Stark");
    expect((await resolveAuthorName("999999999999999@lid", deps())).name).toBe(
      "Stark",
    );
  });

  test("normalizes device suffixes for the lookup and id", async () => {
    const r = await resolveAuthorName("573000000001:12@s.whatsapp.net", deps());
    expect(r.id).toBe(AUTHOR);
  });

  test("LID resolved through its phone number", async () => {
    const r = await resolveAuthorName(
      AUTHOR_LID,
      deps({ pnForLid: async (lid) => (lid === AUTHOR_LID ? AUTHOR : null) }),
    );
    expect(r.name).toBe("Carlos");
    expect(r.id).toBe(AUTHOR_LID);
  });

  test("unknown contact with phone → formatted phone number", async () => {
    const r = await resolveAuthorName("573005556677@s.whatsapp.net", deps());
    expect(r.name).toBe("+573005556677");
  });

  test("unknown LID never shows the internal id", async () => {
    const r = await resolveAuthorName("222222222222222@lid", deps());
    expect(r.name).toBe("Participante");
  });

  test("LID mapping errors are tolerated", async () => {
    const r = await resolveAuthorName(
      "222222222222222@lid",
      deps({ pnForLid: async () => Promise.reject(new Error("boom")) }),
    );
    expect(r.name).toBe("Participante");
  });

  test("requester quoting themselves uses their pushName", async () => {
    const r = await resolveAuthorName("573008889900@s.whatsapp.net", deps(), {
      requesterJid: "573008889900@s.whatsapp.net",
      requesterName: "Yo Mismo",
    });
    expect(r.name).toBe("Yo Mismo");
  });

  test("no author at all", async () => {
    expect((await resolveAuthorName(undefined, deps())).name).toBe(
      "Participante",
    );
  });
});

describe("@username", () => {
  const LID_ONLY = "333333333333333@lid";

  test("name plus @username from the message cache", async () => {
    const r = await resolveAuthorName(
      AUTHOR,
      deps({ lookupUsername: (j) => (j === AUTHOR ? "carlitos" : undefined) }),
    );
    expect(r).toEqual({ id: AUTHOR, name: "Carlos", username: "carlitos" });
  });

  test("unknown name falls back to @username instead of 'Participante'", async () => {
    const r = await resolveAuthorName(
      LID_ONLY,
      deps({ lookupUsername: () => "solo_user" }),
    );
    expect(r.name).toBe("@solo_user");
    expect(r.username).toBeUndefined(); // not repeated next to the name
  });

  test("group metadata provides the @username of members who never wrote", async () => {
    const groupUsername = mock(async (g: string, j: string) =>
      g === GROUP && j === LID_ONLY ? "@silencioso" : undefined,
    );
    const r = await resolveAuthorName(LID_ONLY, deps({ groupUsername }), {
      chatJid: GROUP,
    });
    expect(r.name).toBe("@silencioso");
    expect(groupUsername).toHaveBeenCalled();
  });

  test("group metadata is not queried outside groups or when cached", async () => {
    const groupUsername = mock(async () => "x");
    await resolveAuthorName(LID_ONLY, deps({ groupUsername }), {
      chatJid: AUTHOR,
    });
    await resolveAuthorName(
      LID_ONLY,
      deps({ groupUsername, lookupUsername: () => "c" }),
      { chatJid: GROUP },
    );
    expect(groupUsername).not.toHaveBeenCalled();
  });

  test("metadata errors fall back to phone / Participante", async () => {
    const r = await resolveAuthorName(
      LID_ONLY,
      deps({
        groupUsername: async () => Promise.reject(new Error("forbidden")),
      }),
      { chatJid: GROUP },
    );
    expect(r.name).toBe("Participante");
  });

  test("the quoted author carries the username; anonymous drops it", async () => {
    const d = deps({
      lookupUsername: (j) => (j === AUTHOR ? "carlitos" : undefined),
    });
    const r = await extractQuotedMessage(
      reply({ conversation: "hola" }),
      d,
      OPTS,
    );
    expect(r.ok && r.message.author.username).toBe("carlitos");
    const anon = await extractQuotedMessage(
      reply({ conversation: "hola" }),
      d,
      {
        anonymous: true,
        includeReply: false,
      },
    );
    expect(anon.ok && anon.message.author.username).toBeUndefined();
  });

  test("cleanUsername", () => {
    expect(cleanUsername(" @@carlos ")).toBe("carlos");
    expect(cleanUsername("@")).toBeUndefined();
    expect(cleanUsername(undefined)).toBeUndefined();
  });
});
