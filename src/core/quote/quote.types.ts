/**
 * Normalized data model for Quote Stickers.
 *
 * Deliberately independent from Baileys: the renderer only ever sees these
 * shapes, so it can be exercised (tests, `bun run quote:preview`) without a
 * WhatsApp connection.
 */

export type QuoteThemeName = "dark" | "light";

export interface QuoteAuthor {
  /** Stable id used for the name colour (normalized JID / LID, or "anonymous"). */
  id: string;
  displayName: string;
  /** WhatsApp @username without "@", shown in grey next to the name. */
  username?: string;
  /** Raw image bytes (any format sharp can read). Optional. */
  avatar?: Buffer;
  /** Identity hidden: neutral name colour, generic avatar. */
  anonymous?: boolean;
}

export interface QuoteMention {
  /** The digits that follow "@" in the raw text (JID / LID user part). */
  user: string;
  /** Name shown instead of the digits. */
  displayName: string;
}

export interface QuoteAttachment {
  /** Stickers are drawn whole and transparent, photos fill the bubble. */
  type: "image" | "sticker";
  data: Buffer;
}

export interface QuoteMessage {
  id: string;
  author: QuoteAuthor;
  /** Raw text with WhatsApp markup (`*bold*`, `_italic_`…). May be empty for an image. */
  text: string;
  /** Original send time. Omitted when unknown: never replaced with "now". */
  timestamp?: Date;
  type: "text" | "image" | "sticker";
  mentions?: QuoteMention[];
  /** Message the author was replying to (only rendered with `/q reply`). */
  quotedMessage?: QuoteMessage;
  attachment?: QuoteAttachment;
}

export interface QuoteRenderOptions {
  theme: QuoteThemeName;
  /** Render the inner reply block when `message.quotedMessage` is present. */
  includeReply: boolean;
}

export type QuoteOutput = "sticker" | "image";

/** Parsed `/q` arguments. */
export interface QuoteCommandOptions {
  theme: QuoteThemeName;
  anonymous: boolean;
  output: QuoteOutput;
  includeReply: boolean;
  help: boolean;
}
