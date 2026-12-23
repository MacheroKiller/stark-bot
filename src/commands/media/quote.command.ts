import type { proto } from "baileys";
import {
  createAndSendQuote,
  sendQuoteText,
} from "../../core/quote/quote.service";
import {
  invalidQuoteOptionsText,
  parseQuoteOptions,
  QUOTE_HELP_TEXT,
  QUOTE_NO_REPLY_TEXT,
} from "../../core/quote/quote.options";
import { getReplyContext } from "../../core/quote/quote.extractor";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

/**
 * `/quote` — reply to a message to turn it into a WhatsApp-style sticker.
 * Options: dark | light | anonymous | image | reply | help (combinable).
 */
export class QuoteCommand implements CommandHandler {
  command: string = Commands.QUOTE;
  description = "Convierte el mensaje respondido en un sticker de cita";

  constructor(
    private readonly run: typeof createAndSendQuote = createAndSendQuote,
    private readonly sendText: (
      chatJid: string,
      text: string,
    ) => Promise<void> = sendQuoteText,
  ) {}

  async execute(
    message: string,
    groupSender: string,
    _userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const parsed = parseQuoteOptions(message);
    if (!parsed.ok) {
      await this.sendText(groupSender, invalidQuoteOptionsText(parsed.invalid));
      return;
    }
    if (parsed.options.help) {
      await this.sendText(groupSender, QUOTE_HELP_TEXT);
      return;
    }
    if (!msgObj || !getReplyContext(msgObj)) {
      await this.sendText(groupSender, QUOTE_NO_REPLY_TEXT);
      return;
    }

    await this.run({
      chatJid: groupSender,
      msg: msgObj,
      options: parsed.options,
    });
  }
}

/** `/q` — alias of `/quote`. */
export class QAliasCommand extends QuoteCommand {
  override command: string = Commands.Q;
}
