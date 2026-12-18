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
import {
  getReplyContext,
  isQuotableContent,
} from "../../core/quote/quote.extractor";
import { createAndSendQuote } from "../../core/quote/quote.service";
import { defaultQuoteOptions } from "../../core/quote/quote.options";

const ASK_MEDIA = [
  "🖼 Enviame una *imagen* o un *video* y lo convierto en sticker.",
  "Los videos salen animados *con sonido* (máx. ~10 s).",
  "También podés responder a una foto/video con `/sticker`.",
  "Si respondés a un *texto*, lo convierto en sticker de cita (más opciones: `/q help`).",
  "_Tenés 2 minutos._",
].join("\n");

export interface StickerCommandDeps {
  sendText: typeof sendMessageToGroup;
  createSticker: typeof createAndSendStickerFromMessage;
  createQuote: typeof createAndSendQuote;
  setPending: typeof setStickerPending;
}

const defaultDeps: StickerCommandDeps = {
  sendText: sendMessageToGroup,
  createSticker: createAndSendStickerFromMessage,
  createQuote: createAndSendQuote,
  setPending: setStickerPending,
};

export class StickerCommand implements CommandHandler {
  command = Commands.STICKER;
  description = "Convierte imagen, video o texto respondido en sticker";

  constructor(private readonly deps: StickerCommandDeps = defaultDeps) {}

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await this.deps.sendText(
        groupSender,
        "Este comando solo funciona en un grupo.\n`/sticker` — convertir imagen/video en sticker",
      );
      return;
    }

    if (!msgObj) {
      await this.deps.sendText(groupSender, ASK_MEDIA);
      this.deps.setPending(groupSender, userSender);
      return;
    }

    const msg = msgObj as WAMessage;

    // Media attached to the same /sticker message (caption "/sticker").
    if (getImageMessage(msg) || getVideoMessage(msg)) {
      await this.deps.createSticker({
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
      await this.deps.createSticker({
        chatJid: groupSender,
        senderJid: userSender,
        sourceMsg: quotedStub,
        quoteMsg: msg,
        clearPending: true,
      });
      return;
    }

    // Reply to a text message → Quote Sticker (same as `/q`).
    const replyCtx = getReplyContext(msg);
    if (replyCtx && isQuotableContent(replyCtx.quotedMessage)) {
      await this.deps.createQuote({
        chatJid: groupSender,
        msg,
        options: defaultQuoteOptions(),
      });
      return;
    }

    this.deps.setPending(groupSender, userSender);
    await this.deps.sendText(groupSender, ASK_MEDIA);
  }
}
