import {
  isEmojiGrapheme,
  splitGraphemes,
  type StyledRun,
  type TextStyle,
} from "./text-format";

/**
 * Line breaking for styled runs. Pure: widths come from the injected
 * `measure`, so the same code drives the canvas renderer and unit tests.
 *
 * - Breaks on spaces; keeps consecutive spaces inside a line.
 * - Honours "\n" (paragraphs and empty lines).
 * - Words wider than the line are split by grapheme, so an emoji, a flag or
 *   a ZWJ family is never cut in half.
 * - Past `maxLines`, the last visible line ends with "…".
 */

export type MeasureFn = (text: string, style: TextStyle) => number;

export interface LinePiece {
  text: string;
  style: TextStyle;
  width: number;
}

export interface LayoutLine {
  pieces: LinePiece[];
  /** Width without trailing spaces. */
  width: number;
}

export interface TextLayout {
  lines: LayoutLine[];
  /** Widest line. */
  width: number;
  truncated: boolean;
}

interface Glyph {
  text: string;
  style: TextStyle;
}

type Token =
  | { type: "newline" }
  | { type: "space"; glyphs: Glyph[] }
  | { type: "word"; glyphs: Glyph[] };

const ELLIPSIS = "…";

function sameStyle(a: TextStyle, b: TextStyle): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.strike === b.strike &&
    a.mono === b.mono &&
    a.kind === b.kind &&
    Boolean(a.emoji) === Boolean(b.emoji)
  );
}

function tokenize(runs: readonly StyledRun[]): Token[] {
  const tokens: Token[] = [];
  let current: Token | null = null;

  const push = () => {
    if (current) tokens.push(current);
    current = null;
  };

  for (const run of runs) {
    for (const g of splitGraphemes(run.text)) {
      if (g === "\n" || g === "\r\n") {
        push();
        tokens.push({ type: "newline" });
        continue;
      }
      // Tabs and other blanks render as a plain space.
      const isBlank = /^\s+$/u.test(g);
      const emoji = !isBlank && isEmojiGrapheme(g);
      const glyph: Glyph = {
        text: isBlank ? " " : g,
        style: emoji ? { ...run.style, emoji } : run.style,
      };
      const type = isBlank ? "space" : "word";
      if (current && current.type === type) {
        (current as { glyphs: Glyph[] }).glyphs.push(glyph);
      } else {
        push();
        current = { type, glyphs: [glyph] };
      }
    }
  }
  push();
  return tokens;
}

/** Groups glyphs into same-style pieces and measures them. */
function toPieces(glyphs: readonly Glyph[], measure: MeasureFn): LinePiece[] {
  const pieces: LinePiece[] = [];
  for (const glyph of glyphs) {
    const last = pieces[pieces.length - 1];
    if (last && sameStyle(last.style, glyph.style)) {
      last.text += glyph.text;
    } else {
      pieces.push({ text: glyph.text, style: glyph.style, width: 0 });
    }
  }
  for (const piece of pieces) piece.width = measure(piece.text, piece.style);
  return pieces;
}

function piecesWidth(pieces: readonly LinePiece[]): number {
  return pieces.reduce((sum, p) => sum + p.width, 0);
}

class LineBuilder {
  readonly lines: LayoutLine[] = [];
  private glyphs: Glyph[] = [];
  private width = 0;

  constructor(
    private readonly maxWidth: number,
    private readonly measure: MeasureFn,
  ) {}

  get currentWidth(): number {
    return this.width;
  }

  get isEmpty(): boolean {
    return this.glyphs.length === 0;
  }

  add(glyphs: readonly Glyph[], width: number): void {
    this.glyphs.push(...glyphs);
    this.width += width;
  }

  breakLine(): void {
    // Trailing spaces never count toward the line width.
    let end = this.glyphs.length;
    while (end > 0 && this.glyphs[end - 1]!.text === " ") end--;
    const pieces = toPieces(this.glyphs.slice(0, end), this.measure);
    this.lines.push({ pieces, width: piecesWidth(pieces) });
    this.glyphs = [];
    this.width = 0;
  }

  /** Splits an over-long word grapheme by grapheme. */
  addLongWord(glyphs: readonly Glyph[]): void {
    for (const glyph of glyphs) {
      const w = this.measure(glyph.text, glyph.style);
      if (this.width + w > this.maxWidth && !this.isEmpty) this.breakLine();
      this.add([glyph], w);
    }
  }
}

function measureGlyphs(glyphs: readonly Glyph[], measure: MeasureFn): number {
  return piecesWidth(toPieces(glyphs, measure));
}

function ellipsize(
  line: LayoutLine,
  maxWidth: number,
  measure: MeasureFn,
): LayoutLine {
  const style = line.pieces[line.pieces.length - 1]?.style ?? {
    bold: false,
    italic: false,
    strike: false,
    mono: false,
    kind: "text" as const,
  };
  const ellipsisStyle: TextStyle = {
    ...style,
    kind: "text",
    strike: false,
    emoji: false,
  };
  const ellipsisWidth = measure(ELLIPSIS, ellipsisStyle);

  const glyphs: Glyph[] = line.pieces.flatMap((p) =>
    splitGraphemes(p.text).map((text) => ({ text, style: p.style })),
  );
  while (
    glyphs.length > 0 &&
    measureGlyphs(glyphs, measure) + ellipsisWidth > maxWidth
  ) {
    glyphs.pop();
  }
  while (glyphs.length > 0 && glyphs[glyphs.length - 1]!.text === " ") {
    glyphs.pop();
  }
  glyphs.push({ text: ELLIPSIS, style: ellipsisStyle });
  const pieces = toPieces(glyphs, measure);
  return { pieces, width: piecesWidth(pieces) };
}

export function layoutText(
  runs: readonly StyledRun[],
  opts: { maxWidth: number; maxLines: number; measure: MeasureFn },
): TextLayout {
  const { maxWidth, maxLines, measure } = opts;
  const builder = new LineBuilder(maxWidth, measure);
  const tokens = tokenize(runs);

  for (const token of tokens) {
    if (token.type === "newline") {
      builder.breakLine();
      continue;
    }
    const width = measureGlyphs(token.glyphs, measure);

    if (token.type === "space") {
      if (builder.currentWidth + width > maxWidth) builder.breakLine();
      else builder.add(token.glyphs, width);
      continue;
    }

    if (builder.currentWidth + width <= maxWidth) {
      builder.add(token.glyphs, width);
    } else if (width <= maxWidth) {
      builder.breakLine();
      builder.add(token.glyphs, width);
    } else {
      builder.addLongWord(token.glyphs);
    }
  }
  if (
    !builder.isEmpty ||
    builder.lines.length === 0 ||
    tokens.at(-1)?.type === "newline"
  ) {
    builder.breakLine();
  }

  let lines = builder.lines;
  // Drop trailing empty lines (a message ending in "\n\n").
  while (lines.length > 1 && lines[lines.length - 1]!.pieces.length === 0) {
    lines = lines.slice(0, -1);
  }

  let truncated = false;
  if (lines.length > maxLines) {
    truncated = true;
    lines = lines.slice(0, maxLines);
    const last = lines[lines.length - 1]!;
    lines[lines.length - 1] = ellipsize(last, maxWidth, measure);
  }

  const width = lines.reduce((max, l) => Math.max(max, l.width), 0);
  return { lines, width, truncated };
}
