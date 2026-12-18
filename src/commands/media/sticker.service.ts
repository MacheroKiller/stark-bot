import {
  downloadMediaMessage,
  type proto,
  type WAMessage,
} from "baileys";
import logger from "../../shared/utils/logger/logger";
import {
  imageToStickerWebp,
  STICKER_MAX_BYTES,
  videoToSoundSticker,
} from "./sticker.convert";
import {
  clearStickerPending,
  hasStickerPending,
} from "./sticker.pending";

/** Lazy: send-message → WhatsApp client → command registry. */
async function senders() {
  return import("../../core/whatsapp/send-message");
}

export function getImageMessage(
  msg: WAMessage | proto.IWebMessageInfo,
): proto.Message.IImageMessage | null {
  return msg.message?.imageMessage ?? null;
}

export function getVideoMessage(
  msg: WAMessage | proto.IWebMessageInfo,
): proto.Message.IVideoMessage | null {
  return msg.message?.videoMessage ?? null;
}

export function getQuotedMediaStub(
  msg: WAMessage | proto.IWebMessageInfo,
): WAMessage | null {
  const ctx =
    msg.message?.extendedTextMessage?.contextInfo ??
    msg.message?.imageMessage?.contextInfo ??
    msg.message?.videoMessage?.contextInfo;
  const quoted = ctx?.quotedMessage;
  if (!ctx?.stanzaId || !quoted) return null;
  if (!quoted.imageMessage && !quoted.videoMessage) return null;

  return {
    key: {
      remoteJid: msg.key?.remoteJid ?? undefined,
      id: ctx.stanzaId,
      fromMe: false,
      participant: ctx.participant ?? undefined,
    },
    message: quoted,
  };
}

/** @deprecated Use getQuotedMediaStub */
export function getQuotedImageStub(
  msg: WAMessage | proto.IWebMessageInfo,
): WAMessage | null {
  const stub = getQuotedMediaStub(msg);
  return stub?.message?.imageMessage ? stub : null;
}

async function downloadMediaBuffer(msg: WAMessage): Promise<Buffer> {
  const buffer = await downloadMediaMessage(msg, "buffer", {});
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error("Downloaded media is empty");
  }
  if (buffer.length > STICKER_MAX_BYTES) {
    throw new Error("El archivo es demasiado grande (máx. 8 MB).");
  }
  return buffer;
}

/**
 * Downloads image or video, converts to sticker (video → animated + sound),
 * and sends it to the chat.
 */
export async function createAndSendStickerFromMessage(opts: {
  chatJid: string;
  senderJid: string;
  sourceMsg: WAMessage;
  quoteMsg?: WAMessage;
  clearPending?: boolean;
}): Promise<boolean> {
  const { chatJid, senderJid, sourceMsg, quoteMsg, clearPending } = opts;
  const isVideo = Boolean(getVideoMessage(sourceMsg));
  const isImage = Boolean(getImageMessage(sourceMsg));

  const { sendMessageToGroup, sendStickerToGroup } = await senders();

  if (!isVideo && !isImage) {
    await sendMessageToGroup(
      chatJid,
      "⚠️ Necesito una *imagen* o un *video* para hacer el sticker.",
    );
    return false;
  }

  try {
    const raw = await downloadMediaBuffer(sourceMsg);

    if (isVideo) {
      const parts = await videoToSoundSticker(raw);
      await sendStickerToGroup(chatJid, parts.sticker, quoteMsg ?? sourceMsg, {
        sound: parts.sound,
        isAnimated: true,
      });
    } else {
      const webp = await imageToStickerWebp(raw);
      await sendStickerToGroup(chatJid, webp, quoteMsg ?? sourceMsg);
    }

    if (clearPending) clearStickerPending(chatJid, senderJid);
    return true;
  } catch (error) {
    logger.error("[/sticker] Failed to create sticker", { error, chatJid });
    const detail =
      error instanceof Error &&
      (error.message.includes("demasiado grande") ||
        error.message.includes("too large"))
        ? "El archivo es demasiado grande (máx. 8 MB)."
        : "No pude convertir ese media en sticker. Probá con otra foto o video corto.";
    await sendMessageToGroup(chatJid, `⚠️ ${detail}`);
    if (clearPending) clearStickerPending(chatJid, senderJid);
    return false;
  }
}

/**
 * Handles a follow-up image/video after /sticker asked for media.
 * @returns true if this message was consumed as a sticker request.
 */
export async function handlePendingStickerImage(opts: {
  chatJid: string;
  senderJid: string;
  msg: WAMessage;
}): Promise<boolean> {
  if (!hasStickerPending(opts.chatJid, opts.senderJid)) return false;
  if (!getImageMessage(opts.msg) && !getVideoMessage(opts.msg)) {
    return false;
  }

  return createAndSendStickerFromMessage({
    chatJid: opts.chatJid,
    senderJid: opts.senderJid,
    sourceMsg: opts.msg,
    quoteMsg: opts.msg,
    clearPending: true,
  });
}
