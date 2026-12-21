import type { QuoteMention } from "./quote.types";

/**
 * WhatsApp text markup → styled runs.
 *
 * Supported, following WhatsApp's own rules: `*bold*`, `_italic_`,
 * `~strike~`, `` `inline code` `` and ```` ```monospace``` ````. Markers only
 * apply at word boundaries and never span a line break (except ```), so
 * `2*3*4`, `snake_case_name` or a lone `*` stay literal, exactly as in the app.
 */

export interface TextStyle {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  mono: boolean;
  kind: "text" | "link" | "mention";
  /** Set by the layout per grapheme: draw with the colour emoji font first. */
  emoji?: boolean;
}

export interface StyledRun {
  text: string;
  style: TextStyle;
}

export const PLAIN_STYLE: TextStyle = {
  bold: false,
  italic: false,
  strike: false,
  mono: false,
  kind: "text",
};

type Marker = "```" | "`" | "*" | "_" | "~";
const MARKERS: Marker[] = ["```", "`", "*", "_", "~"];

const WORD_CHAR = /[\p{L}\p{N}]/u;

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && WORD_CHAR.test(ch);
}

function isSpace(ch: string | undefined): boolean {
  return ch !== undefined && /\s/.test(ch);
}

function applyMarker(style: TextStyle, marker: Marker): TextStyle {
  switch (marker) {
    case "*":
      return { ...style, bold: true };
    case "_":
      return { ...style, italic: true };
    case "~":
      return { ...style, strike: true };
    default:
      return { ...style, mono: true };
  }
}

/** Index of the closing marker, or -1. */
function findClosing(
  text: string,
  marker: Marker,
  contentStart: number,
): number {
  const multiline = marker === "```";
  for (let j = contentStart + 1; j <= text.length - marker.length; j++) {
    const ch = text[j];
    if (!multiline && ch === "\n") return -1;
    if (!text.startsWith(marker, j)) continue;
    if (isSpace(text[j - 1])) continue;
    if (isWordChar(text[j + marker.length])) continue;
    return j;
  }
  return -1;
}

function parseMarkup(text: string, style: TextStyle): StyledRun[] {
  const runs: StyledRun[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer) runs.push({ text: buffer, style });
    buffer = "";
  };

  let i = 0;
  while (i < text.length) {
    const marker = MARKERS.find((m) => text.startsWith(m, i));
    if (marker && !isWordChar(text[i - 1])) {
      const contentStart = i + marker.length;
      const next = text[contentStart];
      if (
        next !== undefined &&
        !isSpace(next) &&
        !text.startsWith(marker, contentStart)
      ) {
        const close = findClosing(text, marker, contentStart);
        if (close > contentStart) {
          flush();
          const inner = text.slice(contentStart, close);
          const innerStyle = applyMarker(style, marker);
          if (innerStyle.mono) runs.push({ text: inner, style: innerStyle });
          else runs.push(...parseMarkup(inner, innerStyle));
          i = close + marker.length;
          continue;
        }
      }
    }
    buffer += text[i];
    i++;
  }
  flush();
  return runs;
}

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"]+/giu;
const MENTION_RE = /@(\d{5,20})\b/g;
const TRAILING_PUNCT = /[.,!?;:)\]}'"»]+$/u;

interface Span {
  start: number;
  end: number;
  kind: "link" | "mention";
  replacement?: string;
}

function findSpans(text: string, mentions: Map<string, string>): Span[] {
  const spans: Span[] = [];

  for (const match of text.matchAll(URL_RE)) {
    const raw = match[0];
    const trimmed = raw.replace(TRAILING_PUNCT, "");
    if (!trimmed) continue;
    const start = match.index ?? 0;
    spans.push({ start, end: start + trimmed.length, kind: "link" });
  }

  for (const match of text.matchAll(MENTION_RE)) {
    const user = match[1] ?? "";
    const name = mentions.get(user);
    if (!name) continue;
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (spans.some((s) => start < s.end && end > s.start)) continue;
    // Names that are already "@username" must not become "@@username".
    const label = name.startsWith("@") ? name : `@${name}`;
    spans.push({ start, end, kind: "mention", replacement: label });
  }

  return spans.sort((a, b) => a.start - b.start);
}

/** Splits a run into links / mentions (mono runs are left untouched). */
function decorateRun(
  run: StyledRun,
  mentions: Map<string, string>,
): StyledRun[] {
  if (run.style.mono) return [run];
  const spans = findSpans(run.text, mentions);
  if (spans.length === 0) return [run];

  const out: StyledRun[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      out.push({ text: run.text.slice(cursor, span.start), style: run.style });
    }
    out.push({
      text: span.replacement ?? run.text.slice(span.start, span.end),
      style: { ...run.style, kind: span.kind },
    });
    cursor = span.end;
  }
  if (cursor < run.text.length) {
    out.push({ text: run.text.slice(cursor), style: run.style });
  }
  return out;
}

/**
 * Full pipeline: markup → runs → links and mentions (`@573001112233` becomes
 * `@Name` when the message lists that mention).
 */
export function formatWhatsAppText(
  text: string,
  mentions: readonly QuoteMention[] = [],
): StyledRun[] {
  const mentionMap = new Map(mentions.map((m) => [m.user, m.displayName]));
  return parseMarkup(text, PLAIN_STYLE).flatMap((run) =>
    decorateRun(run, mentionMap),
  );
}

/** Plain text without markup (for the inner reply preview). */
export function stripWhatsAppMarkup(text: string): string {
  return parseMarkup(text, PLAIN_STYLE)
    .map((r) => r.text)
    .join("");
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const EMOJI_GRAPHEME =
  /\p{Emoji_Presentation}|\uFE0F|\u200D|\u20E3|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}]/u;

/**
 * True for graphemes WhatsApp draws as a colour emoji. Text-default symbols
 * (©, ™, ↔) stay text unless followed by VS16.
 */
export function isEmojiGrapheme(grapheme: string): boolean {
  return EMOJI_GRAPHEME.test(grapheme);
}

export function splitGraphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

/**
 * Cuts to `maxGraphemes` user-perceived characters (an emoji family or a
 * flag counts as one) and appends "…" when something was removed.
 */
export function truncateGraphemes(text: string, maxGraphemes: number): string {
  const graphemes = splitGraphemes(text);
  if (graphemes.length <= maxGraphemes) return text;
  return `${graphemes.slice(0, maxGraphemes).join("").trimEnd()}…`;
}
