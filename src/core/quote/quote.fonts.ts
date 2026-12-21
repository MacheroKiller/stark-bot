import { existsSync } from "node:fs";
import { join } from "node:path";
import { GlobalFonts } from "@napi-rs/canvas";
import logger from "../../shared/utils/logger/logger";

/**
 * Font setup for the quote renderer.
 *
 * Text fonts ship with the repo (assets/fonts, see assets/fonts/README.md),
 * so text looks the same locally and in Docker. The colour emoji font is
 * ~10–25 MB, so it is not committed: it is loaded from
 * assets/fonts/NotoColorEmoji.ttf when present, otherwise from the usual
 * system locations (the Docker image installs `fonts-noto-color-emoji`).
 * Without it, emojis fall back to monochrome DejaVu glyphs.
 */

const FONTS_DIR = join(import.meta.dir, "../../../assets/fonts");

export const QUOTE_FONT_SANS = "QuoteSans";
const QUOTE_FONT_SANS_BOLD = "QuoteSansBold";
const QUOTE_FONT_SANS_ITALIC = "QuoteSansItalic";
const QUOTE_FONT_SANS_BOLD_ITALIC = "QuoteSansBoldItalic";
export const QUOTE_FONT_MONO = "QuoteMono";
export const QUOTE_FONT_EMOJI = "QuoteEmoji";
export const QUOTE_FONT_FALLBACK = "QuoteFallback";

const EMOJI_FONT_CANDIDATES = [
  join(FONTS_DIR, "NotoColorEmoji.ttf"),
  "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf", // Debian / Ubuntu
  "/usr/share/fonts/noto/NotoColorEmoji.ttf", // Arch
  "/usr/share/fonts/google-noto-color-emoji-fonts/NotoColorEmoji.ttf", // Fedora
  "/usr/share/fonts/noto-emoji/NotoColorEmoji.ttf", // Alpine
  "/System/Library/Fonts/Apple Color Emoji.ttc", // macOS (dev)
];

/** Optional wide-coverage fallbacks (CJK, Arabic…) if the host has them. */
const EXTRA_FALLBACK_CANDIDATES = [
  "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
  "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
  "/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf",
  "/usr/share/fonts/noto/NotoSansArabic-Regular.ttf",
];

let registered = false;
let emojiAvailable = false;

function register(path: string, family: string): boolean {
  try {
    return GlobalFonts.registerFromPath(path, family) !== null;
  } catch (error) {
    logger.warn(`[quote] Could not register font ${path}`, { error });
    return false;
  }
}

export function ensureQuoteFonts(): void {
  if (registered) return;
  registered = true;

  // One alias per face: Skia does not pick weight/style reliably when
  // several files share an alias.
  register(join(FONTS_DIR, "Roboto-Regular.ttf"), QUOTE_FONT_SANS);
  register(join(FONTS_DIR, "Roboto-Bold.ttf"), QUOTE_FONT_SANS_BOLD);
  register(join(FONTS_DIR, "Roboto-Italic.ttf"), QUOTE_FONT_SANS_ITALIC);
  register(
    join(FONTS_DIR, "Roboto-BoldItalic.ttf"),
    QUOTE_FONT_SANS_BOLD_ITALIC,
  );
  register(join(FONTS_DIR, "RobotoMono-Regular.ttf"), QUOTE_FONT_MONO);
  register(join(FONTS_DIR, "DejaVuSans.ttf"), QUOTE_FONT_FALLBACK);
  register(join(FONTS_DIR, "DejaVuSans-Bold.ttf"), QUOTE_FONT_FALLBACK);

  const emojiPath = EMOJI_FONT_CANDIDATES.find((p) => existsSync(p));
  emojiAvailable = emojiPath ? register(emojiPath, QUOTE_FONT_EMOJI) : false;
  if (!emojiAvailable) {
    logger.warn(
      "[quote] No colour emoji font found; emojis will render monochrome. Install fonts-noto-color-emoji or add assets/fonts/NotoColorEmoji.ttf.",
    );
  }

  for (const path of EXTRA_FALLBACK_CANDIDATES) {
    if (existsSync(path)) register(path, QUOTE_FONT_FALLBACK);
  }
}

export function hasColorEmojiFont(): boolean {
  ensureQuoteFonts();
  return emojiAvailable;
}

function sansFace(bold: boolean, italic: boolean): string {
  if (bold && italic) return QUOTE_FONT_SANS_BOLD_ITALIC;
  if (bold) return QUOTE_FONT_SANS_BOLD;
  if (italic) return QUOTE_FONT_SANS_ITALIC;
  return QUOTE_FONT_SANS;
}

/**
 * CSS font shorthand with the fallback chain (Skia falls back per glyph).
 * `emoji: true` puts the colour emoji font first: needed for ZWJ / VS16
 * sequences (❤️‍🔥, 🏳️‍🌈) whose first code point also exists in a text font,
 * which would otherwise split the sequence across fonts.
 */
export function quoteFont(
  size: number,
  opts: {
    bold?: boolean;
    italic?: boolean;
    mono?: boolean;
    emoji?: boolean;
  } = {},
): string {
  const sans = sansFace(Boolean(opts.bold), Boolean(opts.italic));
  const families = (
    opts.emoji
      ? [QUOTE_FONT_EMOJI, sans, QUOTE_FONT_FALLBACK]
      : [
          opts.mono ? QUOTE_FONT_MONO : null,
          sans,
          QUOTE_FONT_EMOJI,
          QUOTE_FONT_FALLBACK,
        ]
  )
    .filter(Boolean)
    .join(", ");
  // Synthetic bold/italic only where the face lacks it (mono, fallbacks).
  const style = opts.italic && opts.mono ? "italic " : "";
  const weight = opts.bold && opts.mono ? "bold " : "";
  return `${style}${weight}${size}px ${families}`;
}
