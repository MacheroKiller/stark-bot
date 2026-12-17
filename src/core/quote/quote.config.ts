import type { QuoteThemeName } from "./quote.types";

/**
 * Central knobs for Quote Stickers. Plain constants on purpose: none of them
 * needs to change per deployment, so they are not environment variables.
 */
export const QUOTE_CONFIG = {
  defaultTheme: "dark" as QuoteThemeName,
  /** Longer texts are cut (by grapheme) and end with "…". */
  maxTextLength: 1000,
  /** Rendered lines in the main bubble; the last visible one ends with "…". */
  maxLines: 22,
  /** Lines shown inside the inner reply block. */
  maxReplyLines: 2,
  /** Inner reply blocks rendered (no deeper recursion). */
  maxQuoteDepth: 1,
  /** WhatsApp static stickers are 512×512 WebP. */
  stickerSize: 512,
  /** First WebP quality tried; lowered step by step to fit the size limit. */
  webpQuality: 85,
  /** WhatsApp rejects static stickers above 100 KB. */
  stickerMaxBytes: 100 * 1024,
  /** Render scale: logical px × scale = output px (crisp PNG / sticker). */
  renderScale: 3,
  /** Hard cap on the PNG canvas height (logical px) to bound memory. */
  maxCanvasHeight: 1400,
  avatarCacheTtlMs: 15 * 60_000,
  avatarCacheMaxEntries: 200,
  avatarDownloadTimeoutMs: 5_000,
  avatarMaxBytes: 2 * 1024 * 1024,
  /** Quoted image download cap (same as /sticker). */
  imageMaxBytes: 8 * 1024 * 1024,
  maxConcurrentRenders: 3,
  /** Requests waiting beyond this are refused with a "busy" message. */
  maxQueuedRenders: 20,
  /** Time shown on the bubble. */
  timeZone: "America/Bogota",
  anonymousName: "Anónimo",
  unknownAuthorName: "Participante",
} as const;
