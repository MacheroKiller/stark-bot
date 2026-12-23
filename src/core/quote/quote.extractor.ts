import type { proto, WAMessage } from "baileys";
import {
  isGroupJid,
  isLidJid,
  jidUser,
  normalizeUserJid,
  phoneFromJid,
} from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { QUOTE_CONFIG } from "./quote.config";
import type { QuoteMention, QuoteMessage } from "./quote.types";

/**
 * Baileys reply → normalized {@link QuoteMessage}.
 *
 * Every WhatsApp-side lookup is injected through {@link QuoteExtractorDeps},
 * so this is testable with plain objects and the renderer never sees a
 * Baileys type.
 */

export interface QuoteExtractorDeps {
  /** Bot identities (PN JID and LID), to recognise quotes of its own messages. */
  botJids(): string[];
  botName(): string | undefined;
  /** Known display name (pushName) for a JID or LID. */
  lookupName(jid: string): string | undefined;
  /** Known WhatsApp @username (without "@") seen on a message from this JID/LID. */
  lookupUsername(jid: string): string | undefined;
  /** @username of a group member from the group metadata (works for silent members). */
  groupUsername(groupJid: string, jid: string): Promise<string | undefined>;
  /** LID → phone-number JID, when WhatsApp shared the mapping. */
  pnForLid(lid: string): Promise<string | null | undefined>;
  /** Original send time (ms) and reply info, if the message was seen live. */
  lookupMessage(
    chatJid: string,
    id: string,
  ):
    | {
        timestamp?: number;
        replyTo?: {
          id?: string;
          participant?: string;
          preview: string;
          isImage: boolean;
          sticker?: proto.Message.IStickerMessage;
          image?: proto.Message.IImageMessage;
        };
      }
    | undefined;
  getAvatar(jid: string): Promise<Buffer | undefined>;
  /** Downloads a photo or a sticker. */
  downloadImage(stub: WAMessage): Promise<Buffer>;
}

export type ExtractResult =
  | { ok: true; message: QuoteMessage }
  | { ok: false; reason: "no-quote" | "empty" | "unsupported" };

export interface ExtractOptions {
  anonymous: boolean;
  includeReply: boolean;
}

/** contextInfo of the command message, whatever its type. */
export function getReplyContext(
  msg: proto.IWebMessageInfo,
): proto.IContextInfo | undefined {
  const m = msg.message ? unwrap(msg.message) : undefined;
  const ctx = m ? innerContext(m) : undefined;
  return ctx?.quotedMessage ? ctx : undefined;
}

/** Unwraps ephemeral / edited containers; view-once stays recognisable. */
function unwrap(message: proto.IMessage): proto.IMessage {
  let current: proto.IMessage = message;
  for (let i = 0; i < 4; i++) {
    const inner =
      current.ephemeralMessage?.message ??
      current.documentWithCaptionMessage?.message ??
      current.editedMessage?.message;
    if (!inner) break;
    current = inner;
  }
  return current;
}

function isViewOnce(message: proto.IMessage): boolean {
  return Boolean(
    message.viewOnceMessage ||
    message.viewOnceMessageV2 ||
    message.viewOnceMessageV2Extension ||
    message.imageMessage?.viewOnce ||
    message.videoMessage?.viewOnce,
  );
}

function innerContext(message: proto.IMessage): proto.IContextInfo | undefined {
  return (message.extendedTextMessage?.contextInfo ??
    message.imageMessage?.contextInfo ??
    message.videoMessage?.contextInfo ??
    message.stickerMessage?.contextInfo ??
    undefined) as proto.IContextInfo | undefined;
}

function textOf(message: proto.IMessage): string {
  return (
    message.conversation ??
    message.extendedTextMessage?.text ??
    message.imageMessage?.caption ??
    message.videoMessage?.caption ??
    message.documentMessage?.caption ??
    ""
  );
}

/** True when the reply targets content `/q` can draw (text or image). */
export function isQuotableContent(
  message: proto.IMessage | null | undefined,
): boolean {
  if (!message) return false;
  const m = unwrap(message);
  if (isViewOnce(m)) return false;
  return Boolean(textOf(m).trim() || m.imageMessage);
}

function sameUser(a: string, b: string): boolean {
  return normalizeUserJid(a) === normalizeUserJid(b);
}

/** "@Carlos_99" / "carlos_99 " → "carlos_99"; undefined when blank. */
export function cleanUsername(
  raw: string | null | undefined,
): string | undefined {
  const value = raw?.trim().replace(/^@+/, "");
  return value ? value : undefined;
}

export interface ResolvedAuthor {
  id: string;
  /** Label for the bubble: profile name, else "@username", else phone, else generic. */
  name: string;
  /** WhatsApp @username (without "@"), shown next to the name when both exist. */
  username?: string;
}

async function resolveUsername(
  jids: string[],
  deps: QuoteExtractorDeps,
  chatJid: string | undefined,
): Promise<string | undefined> {
  for (const jid of jids) {
    const cached = cleanUsername(deps.lookupUsername(jid));
    if (cached) return cached;
  }
  if (chatJid && isGroupJid(chatJid)) {
    for (const jid of jids) {
      try {
        const fromGroup = cleanUsername(await deps.groupUsername(chatJid, jid));
        if (fromGroup) return fromGroup;
      } catch {
        // Metadata unavailable: keep going with the other sources.
      }
    }
  }
  return undefined;
}

/**
 * Name and @username for a participant, best source first:
 * bot's own name → cached pushName (JID, then its PN when it is a LID) →
 * the requester's own pushName when they quote themselves → @username
 * (seen on a message or from the group metadata) → phone number → generic
 * label. A bare LID is never shown.
 */
export async function resolveAuthorName(
  jid: string | undefined,
  deps: QuoteExtractorDeps,
  hints: {
    requesterJid?: string;
    requesterName?: string | null;
    chatJid?: string;
  } = {},
): Promise<ResolvedAuthor> {
  if (!jid) return { id: "unknown", name: QUOTE_CONFIG.unknownAuthorName };
  const id = normalizeUserJid(jid);

  if (deps.botJids().some((b) => sameUser(b, jid))) {
    return { id, name: deps.botName() || "Stark Bot" };
  }

  let pn: string | undefined;
  const pnOnce = async () => {
    if (pn !== undefined || !isLidJid(id)) return pn;
    try {
      pn = (await deps.pnForLid(id)) ?? undefined;
    } catch {
      pn = undefined;
    }
    return pn;
  };

  let name = deps.lookupName(jid);
  if (
    !name &&
    hints.requesterJid &&
    hints.requesterName &&
    sameUser(hints.requesterJid, jid)
  ) {
    name = hints.requesterName.trim() || undefined;
  }
  if (!name && isLidJid(id)) {
    const viaPn = await pnOnce();
    name = viaPn ? deps.lookupName(viaPn) : undefined;
  }

  const aliases = [jid, ...(pn ? [pn] : [])];
  const username = await resolveUsername(aliases, deps, hints.chatJid);

  if (name) return { id, name, username };
  if (username) return { id, name: `@${username}` };

  const phone = phoneFromJid((await pnOnce()) ?? id);
  return { id, name: phone ?? QUOTE_CONFIG.unknownAuthorName };
}

async function resolveMentions(
  message: proto.IMessage,
  deps: QuoteExtractorDeps,
  chatJid: string,
): Promise<QuoteMention[]> {
  const jids = innerContext(message)?.mentionedJid ?? [];
  const out: QuoteMention[] = [];
  for (const jid of jids.slice(0, 20)) {
    if (!jid) continue;
    const { name } = await resolveAuthorName(jid, deps, { chatJid });
    out.push({ user: jidUser(jid), displayName: name });
  }
  return out;
}

/**
 * The sticker picture (first frame when animated), or its inline thumbnail.
 * Undefined for vector (Lottie) stickers and expired media.
 */
async function loadSticker(
  sticker: proto.Message.IStickerMessage,
  key: WAMessage["key"],
  deps: QuoteExtractorDeps,
): Promise<QuoteMessage["attachment"]> {
  const vector = sticker.isLottie || sticker.mimetype === "application/was";
  const declared = Number(sticker.fileLength ?? 0);
  if (!vector && declared <= QUOTE_CONFIG.imageMaxBytes) {
    try {
      const data = await deps.downloadImage({
        key,
        message: { stickerMessage: sticker },
      });
      if (data.length > 0 && data.length <= QUOTE_CONFIG.imageMaxBytes) {
        return { type: "sticker", data };
      }
    } catch (error) {
      logger.warn("[quote] Quoted sticker unavailable", {
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return sticker.pngThumbnail?.length
    ? { type: "sticker", data: Buffer.from(sticker.pngThumbnail) }
    : undefined;
}

/** The photo a message replied to, or its inline thumbnail. */
async function loadReplyPhoto(
  image: proto.Message.IImageMessage,
  key: WAMessage["key"],
  deps: QuoteExtractorDeps,
): Promise<QuoteMessage["attachment"]> {
  if (Number(image.fileLength ?? 0) <= QUOTE_CONFIG.imageMaxBytes) {
    try {
      const data = await deps.downloadImage({
        key,
        message: { imageMessage: image },
      });
      if (data.length > 0 && data.length <= QUOTE_CONFIG.imageMaxBytes) {
        return { type: "image", data };
      }
    } catch (error) {
      logger.warn("[quote] Replied-to photo unavailable", {
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return image.jpegThumbnail?.length
    ? { type: "image", data: Buffer.from(image.jpegThumbnail) }
    : undefined;
}

async function loadReplyMedia(
  media: {
    sticker?: proto.Message.IStickerMessage | null;
    image?: proto.Message.IImageMessage | null;
  },
  key: WAMessage["key"],
  deps: QuoteExtractorDeps,
): Promise<QuoteMessage["attachment"]> {
  if (media.sticker) return loadSticker(media.sticker, key, deps);
  if (media.image) return loadReplyPhoto(media.image, key, deps);
  return undefined;
}

async function buildNestedReply(
  chatJid: string,
  quoted: proto.IMessage,
  quotedId: string | undefined,
  deps: QuoteExtractorDeps,
): Promise<QuoteMessage | undefined> {
  // 1) WhatsApp sometimes keeps the inner quote inside the quoted message.
  const inner = innerContext(quoted);
  if (inner?.quotedMessage) {
    const m = unwrap(inner.quotedMessage);
    if (!isViewOnce(m)) {
      const text = textOf(m).trim();
      const sticker = m.stickerMessage ?? undefined;
      if (text || m.imageMessage || sticker) {
        const author = await resolveAuthorName(
          inner.participant ?? undefined,
          deps,
          { chatJid },
        );
        return {
          id: inner.stanzaId ?? "nested",
          author: { id: author.id, displayName: author.name },
          text,
          type: sticker ? "sticker" : m.imageMessage ? "image" : "text",
          attachment: await loadReplyMedia(
            { sticker, image: m.imageMessage },
            {
              remoteJid: chatJid,
              id: inner.stanzaId ?? undefined,
              fromMe: false,
              participant: inner.participant ?? undefined,
            },
            deps,
          ),
        };
      }
    }
  }

  // 2) Otherwise, what we saw live when the quoted message arrived.
  const meta = quotedId ? deps.lookupMessage(chatJid, quotedId) : undefined;
  const reply = meta?.replyTo;
  if (reply && (reply.preview.trim() || reply.isImage || reply.sticker)) {
    const author = await resolveAuthorName(reply.participant, deps, {
      chatJid,
    });
    return {
      id: "nested",
      author: { id: author.id, displayName: author.name },
      text: reply.preview,
      type: reply.sticker ? "sticker" : reply.isImage ? "image" : "text",
      attachment: await loadReplyMedia(
        reply,
        {
          remoteJid: chatJid,
          id: reply.id,
          fromMe: false,
          participant: reply.participant,
        },
        deps,
      ),
    };
  }
  return undefined;
}

export async function extractQuotedMessage(
  msg: proto.IWebMessageInfo,
  deps: QuoteExtractorDeps,
  opts: ExtractOptions,
): Promise<ExtractResult> {
  const ctx = getReplyContext(msg);
  if (!ctx?.quotedMessage) return { ok: false, reason: "no-quote" };

  const chatJid = msg.key?.remoteJid ?? "";
  const quoted = unwrap(ctx.quotedMessage as proto.IMessage);
  // Never reveal view-once media (or its caption) through a quote.
  if (isViewOnce(quoted)) return { ok: false, reason: "unsupported" };

  // Author: `participant` in groups (and usually in DMs too); in a DM
  // without it, the other side of the chat wrote it.
  const authorJid =
    ctx.participant ??
    (chatJid && !isGroupJid(chatJid) ? chatJid : undefined) ??
    undefined;

  const text = textOf(quoted).trim();
  const imageMessage = quoted.imageMessage ?? undefined;
  const stickerMessage = quoted.stickerMessage ?? undefined;
  if (!text && !imageMessage && !stickerMessage) {
    return { ok: false, reason: "empty" };
  }

  const quotedId = ctx.stanzaId ?? undefined;
  const meta = quotedId ? deps.lookupMessage(chatJid, quotedId) : undefined;

  let author: QuoteMessage["author"];
  if (opts.anonymous) {
    author = {
      id: "anonymous",
      displayName: QUOTE_CONFIG.anonymousName,
      anonymous: true,
    };
  } else {
    const resolved = await resolveAuthorName(authorJid, deps, {
      requesterJid: msg.key?.participant ?? msg.key?.remoteJid ?? undefined,
      requesterName: msg.pushName,
      chatJid,
    });
    const avatar = authorJid
      ? await deps.getAvatar(authorJid).catch(() => undefined)
      : undefined;
    author = {
      id: resolved.id,
      displayName: resolved.name,
      ...(resolved.username ? { username: resolved.username } : {}),
      avatar,
    };
  }

  let attachment: QuoteMessage["attachment"];
  if (imageMessage) {
    const declared = Number(imageMessage.fileLength ?? 0);
    if (declared <= QUOTE_CONFIG.imageMaxBytes) {
      try {
        const data = await deps.downloadImage({
          key: {
            remoteJid: chatJid,
            id: quotedId,
            fromMe: false,
            participant: ctx.participant ?? undefined,
          },
          message: { imageMessage },
        });
        if (data.length <= QUOTE_CONFIG.imageMaxBytes) {
          attachment = { type: "image", data };
        }
      } catch (error) {
        logger.warn("[quote] Quoted image unavailable, using caption", {
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
    // Media expired / not downloadable and no caption: the thumbnail that
    // came inside the reply is the only picture we legitimately have.
    if (!attachment && !text && imageMessage.jpegThumbnail?.length) {
      attachment = {
        type: "image",
        data: Buffer.from(imageMessage.jpegThumbnail),
      };
    }
    if (!attachment && !text) return { ok: false, reason: "empty" };
  } else if (stickerMessage) {
    attachment = await loadSticker(
      stickerMessage,
      {
        remoteJid: chatJid,
        id: quotedId,
        fromMe: false,
        participant: ctx.participant ?? undefined,
      },
      deps,
    );
    if (!attachment) return { ok: false, reason: "empty" };
  }

  const message: QuoteMessage = {
    id: quotedId ?? "unknown",
    author,
    text,
    type: attachment?.type ?? "text",
    timestamp: meta?.timestamp ? new Date(meta.timestamp) : undefined,
    mentions: await resolveMentions(quoted, deps, chatJid),
    attachment,
  };

  if (opts.includeReply && QUOTE_CONFIG.maxQuoteDepth > 0) {
    const nested = await buildNestedReply(chatJid, quoted, quotedId, deps);
    if (nested) {
      if (
        opts.anonymous &&
        authorJid &&
        nested.author.id === normalizeUserJid(authorJid)
      ) {
        nested.author = { ...author };
      }
      message.quotedMessage = nested;
    }
  }

  return { ok: true, message };
}
