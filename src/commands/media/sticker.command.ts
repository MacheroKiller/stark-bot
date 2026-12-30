import type { proto, WAMessage } from "baileys";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";
import {
  createAndSendStickerFromMessage,
  createAndSendStickerFromSocialUrl,
  getImageMessage,
  getQuotedMediaStub,
  getVideoMessage,
} from "./sticker.service";
import { setStickerPending } from "./sticker.pending";
import {
  firstAllowedSocialUrl,
  quotedMessageText,
  socialUrlFromQuotedMessage,
} from "./social-url";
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
  "O mandá `/sticker` con un link de *Instagram*, *Facebook*, *YouTube* o *TikTok*.",
  "Si respondés a uno de esos links, también bajo el media y lo hago sticker.",
  "Si respondés a un *texto*, lo convierto en sticker de cita (más opciones: `/help quote`).",
  "_Tenés 2 minutos._",
].join("\n");

export const STICKER_FAILED_TEXT =
  "⚠️ No pude crear el sticker. Probá de nuevo.";

export interface StickerCommandDeps {
  sendText: (jid: string, text: string) => Promise<unknown>;
  createSticker: typeof createAndSendStickerFromMessage;
  createSocialSticker: typeof createAndSendStickerFromSocialUrl;
  createQuote: typeof createAndSendQuote;
  setPending: typeof setStickerPending;
}

/** Lazy: send-message reaches the WhatsApp client → command registry. */
async function defaultSendText(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } =
    await import("../../core/whatsapp/send-message");
  return sendMessageToGroup(jid, text);
}

const defaultDeps: StickerCommandDeps = {
  sendText: defaultSendText,
  createSticker: createAndSendStickerFromMessage,
  createSocialSticker: createAndSendStickerFromSocialUrl,
  createQuote: createAndSendQuote,
  setPending: setStickerPending,
};

export class StickerCommand implements CommandHandler {
  command = Commands.STICKER;
  description =
    "Convierte imagen, video, link de Instagram/Facebook/YouTube/TikTok o texto respondido en sticker";

  constructor(private readonly deps: StickerCommandDeps = defaultDeps) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (
      !(await requireGroup(
        groupSender,
        "`/sticker` — convertir imagen/video en sticker",
        this.deps.sendText,
      ))
    ) {
      return;
    }

    const inlineUrl =
      firstAllowedSocialUrl(message) ??
      (msgObj?.message
        ? firstAllowedSocialUrl(quotedMessageText(msgObj.message))
        : null);

    if (!msgObj) {
      try {
        if (inlineUrl) {
          await this.deps.createSocialSticker({
            chatJid: groupSender,
            senderJid: userSender,
            url: inlineUrl.href,
            host: inlineUrl.hostname,
          });
          return;
        }
        await this.deps.sendText(groupSender, ASK_MEDIA);
        this.deps.setPending(groupSender, userSender);
      } catch {
        await this.deps.sendText(groupSender, STICKER_FAILED_TEXT);
      }
      return;
    }

    const msg = msgObj as WAMessage;

    try {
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

      if (inlineUrl) {
        await this.deps.createSocialSticker({
          chatJid: groupSender,
          senderJid: userSender,
          url: inlineUrl.href,
          host: inlineUrl.hostname,
          quoteMsg: msg,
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

      const replyCtx = getReplyContext(msg);
      const socialUrl = socialUrlFromQuotedMessage(replyCtx?.quotedMessage);
      if (socialUrl) {
        await this.deps.createSocialSticker({
          chatJid: groupSender,
          senderJid: userSender,
          url: socialUrl.href,
          host: socialUrl.hostname,
          quoteMsg: msg,
        });
        return;
      }

      // Reply to a text message → Quote Sticker (same as `/q`).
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
    } catch {
      await this.deps.sendText(groupSender, STICKER_FAILED_TEXT);
    }
  }
}
