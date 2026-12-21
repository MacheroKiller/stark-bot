import {
  downloadMediaMessage,
  type proto,
  type WAMessage,
} from "baileys";
import logger from "../../shared/utils/logger/logger";
import {
  imageToStickerWebp,
  STICKER_MAX_BYTES,
  STICKER_VIDEO_INPUT_MAX_BYTES,
  videoToSoundSticker,
} from "./sticker.convert";
import {
  clearStickerPending,
  hasStickerPending,
} from "./sticker.pending";
import {
  downloadSocialMedia,
  SocialDownloadError,
  type DownloadedSocialMedia,
} from "./social-media.download";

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

async function sendConvertedSticker(opts: {
  chatJid: string;
  raw: Buffer;
  kind: "image" | "video";
  quoteMsg?: WAMessage;
}): Promise<void> {
  const { sendStickerToGroup } = await senders();
  if (opts.kind === "video") {
    const parts = await videoToSoundSticker(opts.raw);
    await sendStickerToGroup(opts.chatJid, parts.sticker, opts.quoteMsg, {
      sound: parts.sound,
      isAnimated: true,
    });
    return;
  }
  const webp = await imageToStickerWebp(opts.raw);
  await sendStickerToGroup(opts.chatJid, webp, opts.quoteMsg);
}

function stickerFailureText(error: unknown, _social: boolean): string {
  if (error instanceof SocialDownloadError) {
    if (error.code === "missing-binary") {
      return "No puedo bajar links ahora. Falta yt-dlp en el servidor.";
    }
    if (error.code === "too-large") {
      return "El archivo es demasiado grande (máx. 8 MB).";
    }
    return "No pude bajar ese video o imagen. Si el post es privado o pide sesión, cerrá Edge/Brave e intentá de nuevo.";
  }
  if (
    error instanceof Error &&
    (error.message.includes("demasiado grande") ||
      error.message.includes("too large"))
  ) {
    return "El archivo es demasiado grande (máx. 8 MB).";
  }
  return "No pude convertir ese media en sticker. Probá con otra foto o video corto.";
}

/**
 * Converts a downloaded image/video buffer into a sticker and sends it.
 */
export async function createAndSendStickerFromBuffer(opts: {
  chatJid: string;
  senderJid: string;
  raw: Buffer;
  kind: "image" | "video";
  quoteMsg?: WAMessage;
  clearPending?: boolean;
  social?: boolean;
}): Promise<boolean> {
  const { chatJid, senderJid, raw, kind, quoteMsg, clearPending, social } = opts;

  try {
    const maxBytes =
      kind === "video" ? STICKER_VIDEO_INPUT_MAX_BYTES : STICKER_MAX_BYTES;
    if (raw.length > maxBytes) {
      throw new Error("El archivo es demasiado grande (máx. 8 MB).");
    }
    await sendConvertedSticker({ chatJid, raw, kind, quoteMsg });
    if (clearPending) clearStickerPending(chatJid, senderJid);
    return true;
  } catch (error) {
    logger.error("[/sticker] Failed to create sticker", { error, chatJid });
    await notifyStickerFailure(chatJid, error, Boolean(social));
    if (clearPending) clearStickerPending(chatJid, senderJid);
    return false;
  }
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

  const { sendMessageToGroup } = await senders();

  if (!isVideo && !isImage) {
    await sendMessageToGroup(
      chatJid,
      "⚠️ Necesito una *imagen* o un *video* para hacer el sticker.",
    );
    return false;
  }

  try {
    const raw = await downloadMediaBuffer(sourceMsg);
    return await createAndSendStickerFromBuffer({
      chatJid,
      senderJid,
      raw,
      kind: isVideo ? "video" : "image",
      quoteMsg: quoteMsg ?? sourceMsg,
      clearPending,
    });
  } catch (error) {
    logger.error("[/sticker] Failed to create sticker", { error, chatJid });
    await notifyStickerFailure(chatJid, error, false);
    if (clearPending) clearStickerPending(chatJid, senderJid);
    return false;
  }
}

/**
 * Downloads a public Instagram/Facebook/YouTube/TikTok post and turns it into a sticker.
 * Does not fall back to a quote of the link text.
 */
export async function createAndSendStickerFromSocialUrl(opts: {
  chatJid: string;
  senderJid: string;
  url: string;
  host: string;
  quoteMsg?: WAMessage;
  download?: (url: string) => Promise<DownloadedSocialMedia>;
}): Promise<boolean> {
  const { chatJid, senderJid, url, host, quoteMsg } = opts;
  const download = opts.download ?? downloadSocialMedia;

  try {
    const media = await download(url);
    return await createAndSendStickerFromBuffer({
      chatJid,
      senderJid,
      raw: media.buffer,
      kind: media.kind,
      quoteMsg,
      clearPending: true,
      social: true,
    });
  } catch (error) {
    logger.error("[/sticker] Failed to download social media", {
      error,
      chatJid,
      host,
    });
    await notifyStickerFailure(chatJid, error, true);
    clearStickerPending(chatJid, senderJid);
    return false;
  }
}

async function notifyStickerFailure(
  chatJid: string,
  error: unknown,
  social: boolean,
): Promise<void> {
  try {
    const { sendMessageToGroup } = await senders();
    await sendMessageToGroup(
      chatJid,
      `⚠️ ${stickerFailureText(error, social)}`,
    );
  } catch (sendError) {
    logger.error("[/sticker] Failed to announce sticker error", {
      error: sendError,
      chatJid,
    });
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

  try {
    return await createAndSendStickerFromMessage({
      chatJid: opts.chatJid,
      senderJid: opts.senderJid,
      sourceMsg: opts.msg,
      quoteMsg: opts.msg,
      clearPending: true,
    });
  } catch (error) {
    logger.error("[/sticker] Failed to create sticker", {
      error,
      chatJid: opts.chatJid,
    });
    await notifyStickerFailure(opts.chatJid, error, false);
    clearStickerPending(opts.chatJid, opts.senderJid);
    return true;
  }
}
