import type { proto } from "baileys";
import { TtlCache } from "../../shared/utils/cache/ttl-cache";
import { normalizeUserJid } from "../../shared/utils/jid/jid";

/**
 * Short-lived, in-memory knowledge about recent messages and senders.
 *
 * Baileys hands us the quoted message *content* in a reply, but not its
 * author's display name, @username nor its send time. They are remembered here from
 * the `messages.upsert` stream so `/q` can show them. Memory only, bounded,
 * expiring: nothing is persisted and message text is not stored (only a
 * short preview of what a message replied to, for `/q reply`).
 */

export interface RecentMessageMeta {
  timestamp?: number;
  senderJid?: string;
  /** What this message was replying to (for `/q reply`). */
  replyTo?: {
    id?: string;
    participant?: string;
    preview: string;
    isImage: boolean;
    /** Where to download it, when it was a sticker or photo (no image data). */
    sticker?: proto.Message.IStickerMessage;
    image?: proto.Message.IImageMessage;
  };
}

const NAME_TTL_MS = 7 * 24 * 60 * 60_000;
const MESSAGE_TTL_MS = 24 * 60 * 60_000;
const REPLY_PREVIEW_MAX = 200;

const names = new TtlCache<string, string>({
  ttlMs: NAME_TTL_MS,
  maxEntries: 20_000,
});
const usernames = new TtlCache<string, string>({
  ttlMs: NAME_TTL_MS,
  maxEntries: 20_000,
});
const messages = new TtlCache<string, RecentMessageMeta>({
  ttlMs: MESSAGE_TTL_MS,
  maxEntries: 20_000,
});

function messageKey(chatJid: string, id: string): string {
  return `${chatJid}|${id}`;
}

export function rememberName(
  jid: string | null | undefined,
  name: string | null | undefined,
): void {
  const clean = name?.trim();
  if (!jid || !clean) return;
  names.set(normalizeUserJid(jid), clean);
}

export function lookupName(jid: string | null | undefined): string | undefined {
  if (!jid) return undefined;
  return names.get(normalizeUserJid(jid));
}

/** Stores a WhatsApp @username (without "@"). */
export function rememberUsername(
  jid: string | null | undefined,
  username: string | null | undefined,
): void {
  const clean = username?.trim().replace(/^@+/, "");
  if (!jid || !clean) return;
  usernames.set(normalizeUserJid(jid), clean);
}

export function lookupUsername(
  jid: string | null | undefined,
): string | undefined {
  if (!jid) return undefined;
  return usernames.get(normalizeUserJid(jid));
}

export function lookupMessage(
  chatJid: string | null | undefined,
  id: string | null | undefined,
): RecentMessageMeta | undefined {
  if (!chatJid || !id) return undefined;
  return messages.get(messageKey(chatJid, id));
}

function contextInfoOf(
  message: proto.IMessage | null | undefined,
): proto.IContextInfo | undefined {
  if (!message) return undefined;
  return (message.extendedTextMessage?.contextInfo ??
    message.imageMessage?.contextInfo ??
    message.videoMessage?.contextInfo ??
    message.stickerMessage?.contextInfo ??
    message.documentMessage?.contextInfo ??
    message.audioMessage?.contextInfo ??
    undefined) as proto.IContextInfo | undefined;
}

function previewOf(message: proto.IMessage | null | undefined): {
  text: string;
  isImage: boolean;
} {
  const text =
    message?.conversation ??
    message?.extendedTextMessage?.text ??
    message?.imageMessage?.caption ??
    message?.videoMessage?.caption ??
    "";
  return {
    text: text.slice(0, REPLY_PREVIEW_MAX),
    isImage: Boolean(message?.imageMessage),
  };
}

/** Only the download reference: thumbnails and context are dropped. */
function stickerRef(
  message: proto.IMessage | null | undefined,
): proto.Message.IStickerMessage | undefined {
  const s = message?.stickerMessage;
  if (!s) return undefined;
  return {
    url: s.url,
    directPath: s.directPath,
    mediaKey: s.mediaKey,
    mimetype: s.mimetype,
    fileLength: s.fileLength,
    fileSha256: s.fileSha256,
    fileEncSha256: s.fileEncSha256,
    isLottie: s.isLottie,
  };
}

/** Same for a photo; view-once ones are never kept. */
function imageRef(
  message: proto.IMessage | null | undefined,
): proto.Message.IImageMessage | undefined {
  const i = message?.imageMessage;
  if (!i || i.viewOnce) return undefined;
  return {
    url: i.url,
    directPath: i.directPath,
    mediaKey: i.mediaKey,
    mimetype: i.mimetype,
    fileLength: i.fileLength,
    fileSha256: i.fileSha256,
    fileEncSha256: i.fileEncSha256,
  };
}

/** Called for every upserted message (own messages included). Never throws. */
export function rememberMessage(msg: proto.IWebMessageInfo): void {
  try {
    const key = msg.key;
    const chatJid = key?.remoteJid;
    if (!chatJid || !key?.id) return;

    const senderJid =
      key.participant || (key.fromMe ? undefined : chatJid) || undefined;
    const extra = key as {
      participantAlt?: string;
      remoteJidAlt?: string;
      participantUsername?: string;
      remoteJidUsername?: string;
    };
    const alt = extra.participantAlt ?? extra.remoteJidAlt;

    if (!key.fromMe) {
      if (msg.pushName) {
        rememberName(senderJid, msg.pushName);
        rememberName(alt, msg.pushName);
      }
      // Groups: participant_username; DMs: the chat partner's username.
      const username = key.participant
        ? extra.participantUsername
        : extra.remoteJidUsername;
      if (username) {
        rememberUsername(senderJid, username);
        rememberUsername(alt, username);
      }
    }

    const ctx = contextInfoOf(msg.message);
    let replyTo: RecentMessageMeta["replyTo"];
    if (ctx?.quotedMessage) {
      const preview = previewOf(ctx.quotedMessage);
      replyTo = {
        id: ctx.stanzaId ?? undefined,
        participant: ctx.participant ?? undefined,
        preview: preview.text,
        isImage: preview.isImage,
        sticker: stickerRef(ctx.quotedMessage),
        image: imageRef(ctx.quotedMessage),
      };
    }

    const ts = Number(msg.messageTimestamp ?? 0);
    messages.set(messageKey(chatJid, key.id), {
      timestamp: ts > 0 ? ts * 1000 : undefined,
      senderJid: senderJid ?? undefined,
      replyTo,
    });
  } catch {
    // Best effort only: never affects message handling.
  }
}

/** Test helper. */
export function clearMessageCache(): void {
  names.clear();
  usernames.clear();
  messages.clear();
}
