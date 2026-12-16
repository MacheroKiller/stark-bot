import type { proto, WAMessage } from "baileys";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import {
  createAndSendStickerFromMessage,
  getImageMessage,
  getQuotedMediaStub,
  getVideoMessage,
} from "./sticker.service";
import { setStickerPending } from "./sticker.pending";

const ASK_MEDIA = [
  "🖼 Enviame una *imagen* o un *video* y lo convierto en sticker.",
  "Los videos salen animados *con sonido* (máx. ~10 s).",
  "También podés responder a una foto/video con `/sticker`.",
  "_Tenés 2 minutos._",
].join("\n");

export class StickerCommand implements CommandHandler {
  command = Commands.STICKER;
  description = "Convierte imagen o video en sticker (video con sonido)";

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n`/sticker` — convertir imagen/video en sticker",
      );
      return;
    }

    if (!msgObj) {
      await sendMessageToGroup(groupSender, ASK_MEDIA);
      setStickerPending(groupSender, userSender);
      return;
    }

    const msg = msgObj as WAMessage;

    // Media attached to the same /sticker message (caption "/sticker").
    if (getImageMessage(msg) || getVideoMessage(msg)) {
      await createAndSendStickerFromMessage({
        chatJid: groupSender,
        senderJid: userSender,
        sourceMsg: msg,
        quoteMsg: msg,
        clearPending: true,
      });
      return;
    }

    // Reply to an existing image or video.
    const quotedStub = getQuotedMediaStub(msg);
    if (quotedStub) {
      await createAndSendStickerFromMessage({
        chatJid: groupSender,
        senderJid: userSender,
        sourceMsg: quotedStub,
        quoteMsg: msg,
        clearPending: true,
      });
      return;
    }

    setStickerPending(groupSender, userSender);
    await sendMessageToGroup(groupSender, ASK_MEDIA);
  }
}
