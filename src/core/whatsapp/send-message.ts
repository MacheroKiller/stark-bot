import { type WAMessage, type WAMessageKey, type WASocket } from "baileys";
import {
  BJ_HIT_BUTTON,
  BJ_STAND_BUTTON,
} from "../../commands/casino/bj.buttons.parse";
import logger from "../../shared/utils/logger/logger";
import { whatsappClient } from "./client";

export { BJ_HIT_BUTTON, BJ_STAND_BUTTON };

/**
 * Manages WhatsApp message sending and socket registration.
 * Handles fallback for storing unsent messages as pending.
 */

let socket: WASocket | null = null;

/**
 * Simulates typing before sending
 */
async function simulateTyping(jid: string, duration = 2000) {
  if (!socket) return;
  await socket.presenceSubscribe(jid);
  await socket.sendPresenceUpdate("composing", jid);
  await new Promise((r) => setTimeout(r, duration));
  await socket.sendPresenceUpdate("paused", jid);
}

/**
 * Sends the blackjack turn prompt with hit and stand buttons.
 * @returns true when WhatsApp accepted the button message.
 */
export async function sendBlackjackTurnButtons(
  whatsappId: string,
  message: string,
): Promise<boolean> {
  socket = whatsappClient.getSocket();

  if (!whatsappId || !message) {
    logger.error("❌ Invalid whatsappId or message");
    return false;
  }

  try {
    await simulateTyping(whatsappId, 800);
    await socket.sendMessage(whatsappId, {
      interactive: {
        body: message,
        nativeFlow: {
          buttons: [
            { type: "quick_reply", id: BJ_HIT_BUTTON, text: "Pedir carta" },
            { type: "quick_reply", id: BJ_STAND_BUTTON, text: "Quedarme" },
          ],
        },
      },
    });
    return true;
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to send blackjack buttons: ${errorMessage}`);
    return false;
  }
}

/**
 * Sends a message to a WhatsApp group.
 *
 */
export async function sendMessageToGroup(
  whatsappId: string,
  message: string,
  mention?: string[],
  quoted?: WAMessage,
) {
  socket = whatsappClient.getSocket();

  if (!whatsappId || !message) {
    logger.error("❌ Invalid whatsappId or message");
    return;
  }

  try {
    // Simular "escribiendo"
    await simulateTyping(whatsappId, 3000);

    await socket.sendMessage(
      whatsappId,
      { text: message, mentions: mention ?? [] },
      { quoted },
    );
  } catch (err: any) {
    logger.error(`❌ Failed to send message: ${err?.message || err}`);
  }
}

/**
 * Deletes a group message for everyone (bot must be admin).
 * Ensures `participant` is set when deleting another user's message.
 */
export async function deleteMessageInGroup(
  groupJid: string,
  key: WAMessageKey,
  participantJid?: string,
): Promise<void> {
  socket = whatsappClient.getSocket();

  if (!groupJid || !key?.id) {
    logger.error("❌ Invalid groupJid or message key for delete");
    return;
  }

  const deleteKey: WAMessageKey = {
    remoteJid: key.remoteJid ?? groupJid,
    fromMe: key.fromMe ?? false,
    id: key.id,
    participant: key.participant ?? participantJid,
  };

  try {
    await socket.sendMessage(groupJid, { delete: deleteKey });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to delete message: ${message}`);
  }
}

/**
 * Reacts to an existing message (e.g. ✅ / ❌ on a bet).
 */
export async function reactToMessage(
  whatsappId: string,
  key: WAMessageKey,
  emoji: string,
): Promise<void> {
  socket = whatsappClient.getSocket();

  if (!whatsappId || !key?.id) {
    logger.error("❌ Invalid whatsappId or message key for reaction");
    return;
  }

  try {
    await socket.sendMessage(whatsappId, {
      react: {
        text: emoji,
        key,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to send reaction: ${message}`);
  }
}

/**
 * Sends an image (PNG/JPEG buffer) to a WhatsApp chat/group.
 * Caption may include @mentions when `mention` JIDs are provided.
 */
export async function sendImageToGroup(
  whatsappId: string,
  image: Buffer,
  caption?: string,
  mention?: string[],
  opts?: { quoted?: WAMessage; mimetype?: string },
) {
  socket = whatsappClient.getSocket();

  if (!whatsappId || !image?.length) {
    logger.error("❌ Invalid whatsappId or image buffer");
    return;
  }

  try {
    await simulateTyping(whatsappId, 800);
    await socket.sendMessage(
      whatsappId,
      {
        image,
        caption: caption ?? "",
        mentions: mention ?? [],
        ...(opts?.mimetype ? { mimetype: opts.mimetype } : {}),
      },
      opts?.quoted ? { quoted: opts.quoted } : undefined,
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to send image: ${message}`);
    throw err;
  }
}

/**
 * Sends a WebP sticker (static or animated). Pass `sound` (Ogg Opus) for
 * WhatsApp stickers with audio (Baileys 7.2.3+).
 */
export async function sendStickerToGroup(
  whatsappId: string,
  sticker: Buffer,
  quoted?: WAMessage,
  opts?: { sound?: Buffer; isAnimated?: boolean },
) {
  socket = whatsappClient.getSocket();

  if (!whatsappId || !sticker?.length) {
    logger.error("❌ Invalid whatsappId or sticker buffer");
    return;
  }

  try {
    await socket.sendMessage(
      whatsappId,
      {
        sticker,
        ...(opts?.isAnimated !== undefined
          ? { isAnimated: opts.isAnimated }
          : {}),
        ...(opts?.sound?.length ? { sound: opts.sound } : {}),
      },
      quoted ? { quoted } : undefined,
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to send sticker: ${message}`);
    throw err;
  }
}

/**
 * Sends a WhatsApp “GIF” (muted H.264 MP4 + gifPlayback) to a chat/group.
 * Raw .gif files are not supported by WhatsApp clients.
 */
export async function sendGifToGroup(
  whatsappId: string,
  mp4: Buffer,
  caption?: string,
  mention?: string[],
) {
  socket = whatsappClient.getSocket();

  if (!whatsappId || !mp4?.length) {
    logger.error("❌ Invalid whatsappId or gif/mp4 buffer");
    return;
  }

  try {
    await simulateTyping(whatsappId, 800);
    await socket.sendMessage(whatsappId, {
      video: mp4,
      mimetype: "video/mp4",
      gifPlayback: true,
      caption: caption ?? "",
      mentions: mention ?? [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to send gif: ${message}`);
    throw err;
  }
}
