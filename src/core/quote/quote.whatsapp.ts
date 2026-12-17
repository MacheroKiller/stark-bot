import { downloadMediaMessage, type WAMessage } from "baileys";
import {
  sendImageToGroup,
  sendMessageToGroup,
  sendStickerToGroup,
} from "../whatsapp/send-message";
import { whatsappClient } from "../whatsapp/client";
import { lookupMessage, lookupName } from "../whatsapp/message-cache";
import { AvatarService } from "./avatar.service";
import { renderQuotePng } from "./quote.renderer";
import type { QuoteServiceDeps } from "./quote.service";
import { quotePngToStickerWebp } from "./quote.sticker";

/**
 * Production wiring of Quote Stickers to the live Baileys socket. Kept apart
 * from quote.service so the orchestration stays testable without WhatsApp.
 */

let avatarService: AvatarService | null = null;

function getAvatarService(): AvatarService {
  avatarService ??= new AvatarService((jid) =>
    whatsappClient.getSocket().profilePictureUrl(jid, "image"),
  );
  return avatarService;
}

async function downloadQuotedImage(stub: WAMessage): Promise<Buffer> {
  const sock = whatsappClient.getSocket();
  const buffer = await downloadMediaMessage(stub, "buffer", {}, {
    logger: sock.logger,
    reuploadRequest: sock.updateMediaMessage,
  });
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Empty image");
  }
  return buffer;
}

export function defaultQuoteServiceDeps(): QuoteServiceDeps {
  return {
    extractor: {
      botJids: () => {
        const user = whatsappClient.getSocket().user;
        return [user?.id, user?.lid].filter((j): j is string => Boolean(j));
      },
      botName: () => {
        const user = whatsappClient.getSocket().user;
        return user?.name || user?.notify || undefined;
      },
      lookupName,
      pnForLid: (lid) =>
        whatsappClient.getSocket().signalRepository.lidMapping.getPNForLID(lid),
      lookupMessage,
      getAvatar: (jid) => getAvatarService().getAvatar(jid),
      downloadImage: downloadQuotedImage,
    },
    render: renderQuotePng,
    toSticker: quotePngToStickerWebp,
    sendSticker: (chatJid, webp, quoted) => sendStickerToGroup(chatJid, webp, quoted),
    sendImage: (chatJid, png, quoted) =>
      sendImageToGroup(chatJid, png, undefined, undefined, {
        quoted,
        mimetype: "image/png",
      }),
    sendText: (chatJid, text, quoted) =>
      sendMessageToGroup(chatJid, text, undefined, quoted),
  };
}
