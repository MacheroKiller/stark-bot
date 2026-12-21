import type { proto, WAMessage } from "baileys";
import {
  Semaphore,
  SemaphoreFullError,
} from "../../shared/utils/concurrency/semaphore";
import logger from "../../shared/utils/logger/logger";
import { QUOTE_CONFIG } from "./quote.config";
import {
  extractQuotedMessage,
  type QuoteExtractorDeps,
} from "./quote.extractor";
import {
  QUOTE_BUSY_TEXT,
  QUOTE_EMPTY_TEXT,
  QUOTE_HELP_TEXT,
  QUOTE_NO_REPLY_TEXT,
  QUOTE_RENDER_ERROR_TEXT,
} from "./quote.options";
import type { renderQuotePng } from "./quote.renderer";
import type { quotePngToStickerWebp } from "./quote.sticker";
import type { QuoteCommandOptions } from "./quote.types";

/**
 * `/q` orchestration: extract → render → convert → send, with a global
 * concurrency cap. One failing request only ever answers its own chat.
 */

export interface QuoteServiceDeps {
  extractor: QuoteExtractorDeps;
  render: typeof renderQuotePng;
  toSticker: typeof quotePngToStickerWebp;
  sendSticker(chatJid: string, webp: Buffer, quoted: WAMessage): Promise<void>;
  sendImage(chatJid: string, png: Buffer, quoted: WAMessage): Promise<void>;
  sendText(chatJid: string, text: string, quoted?: WAMessage): Promise<void>;
}

export type QuoteOutcome =
  | "sent"
  | "help"
  | "no-quote"
  | "empty"
  | "busy"
  | "render-error"
  | "send-error";

const limiter = new Semaphore(
  QUOTE_CONFIG.maxConcurrentRenders,
  QUOTE_CONFIG.maxQueuedRenders,
);

/**
 * Real WhatsApp wiring, loaded on first use so this module (and its tests)
 * never import the socket or the senders.
 */
async function loadDefaultDeps(): Promise<QuoteServiceDeps> {
  const { defaultQuoteServiceDeps } = await import("./quote.whatsapp");
  return defaultQuoteServiceDeps();
}

/** Sends a plain text answer (help, usage, errors) through the same deps. */
export async function sendQuoteText(
  chatJid: string,
  text: string,
  deps?: QuoteServiceDeps,
): Promise<void> {
  const d = deps ?? (await loadDefaultDeps());
  await d.sendText(chatJid, text);
}

export async function createAndSendQuote(opts: {
  chatJid: string;
  msg: proto.IWebMessageInfo;
  options: QuoteCommandOptions;
  deps?: QuoteServiceDeps;
}): Promise<QuoteOutcome> {
  const { chatJid, options } = opts;
  const msg = opts.msg as WAMessage;

  let deps: QuoteServiceDeps;
  try {
    deps = opts.deps ?? (await loadDefaultDeps());
  } catch (error) {
    logger.error("[quote] Deps load failed", { chatJid, error });
    // Best-effort reply without the full WhatsApp wiring.
    try {
      const { sendMessageToGroup } = await import("../whatsapp/send-message");
      await sendMessageToGroup(chatJid, QUOTE_RENDER_ERROR_TEXT);
    } catch {
      /* ignore secondary send failure */
    }
    return "render-error";
  }

  if (options.help) {
    await deps.sendText(chatJid, QUOTE_HELP_TEXT);
    return "help";
  }

  let output: Buffer;
  try {
    output = await limiter.run(async () => {
      const extracted = await extractQuotedMessage(msg, deps.extractor, {
        anonymous: options.anonymous,
        includeReply: options.includeReply,
      });
      if (!extracted.ok) throw new ExtractError(extracted.reason);

      const png = await deps.render(extracted.message, {
        theme: options.theme,
        includeReply: options.includeReply,
      });
      return options.output === "image" ? png : await deps.toSticker(png);
    });
  } catch (error) {
    if (error instanceof ExtractError) {
      const text =
        error.reason === "no-quote" ? QUOTE_NO_REPLY_TEXT : QUOTE_EMPTY_TEXT;
      await deps.sendText(chatJid, text, msg);
      return error.reason === "no-quote" ? "no-quote" : "empty";
    }
    if (error instanceof SemaphoreFullError) {
      await deps.sendText(chatJid, QUOTE_BUSY_TEXT, msg);
      return "busy";
    }
    // No message content in logs: only the chat and the error itself.
    logger.error("[quote] Render failed", { chatJid, error });
    await deps.sendText(chatJid, QUOTE_RENDER_ERROR_TEXT, msg);
    return "render-error";
  }

  try {
    if (options.output === "image") await deps.sendImage(chatJid, output, msg);
    else await deps.sendSticker(chatJid, output, msg);
    return "sent";
  } catch (error) {
    logger.error("[quote] Send failed", { chatJid, error });
    await deps.sendText(chatJid, QUOTE_RENDER_ERROR_TEXT, msg);
    return "send-error";
  }
}

class ExtractError extends Error {
  constructor(readonly reason: "no-quote" | "empty" | "unsupported") {
    super(`Quote extraction failed: ${reason}`);
  }
}
