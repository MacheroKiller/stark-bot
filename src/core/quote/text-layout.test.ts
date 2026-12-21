import { describe, expect, test } from "bun:test";
import { formatWhatsAppText, PLAIN_STYLE, splitGraphemes } from "./text-format";
import { layoutText, type LayoutLine } from "./text-layout";

/** Every grapheme is 10px wide: easy to reason about. */
const measure = (text: string) => splitGraphemes(text).length * 10;
const lineText = (line: LayoutLine) => line.pieces.map((p) => p.text).join("");
const layout = (text: string, maxWidth = 100, maxLines = 50) =>
  layoutText(formatWhatsAppText(text), { maxWidth, maxLines, measure });

describe("layoutText", () => {
  test("short text fits in one line with its own width", () => {
    const l = layout("hola");
    expect(l.lines.map(lineText)).toEqual(["hola"]);
    expect(l.width).toBe(40);
    expect(l.truncated).toBe(false);
  });

  test("long text wraps on spaces", () => {
    const l = layout("uno dos tres cuatro cinco seis", 100);
    expect(l.lines.map(lineText)).toEqual([
      "uno dos",
      "tres",
      "cuatro",
      "cinco seis",
    ]);
    for (const line of l.lines) expect(line.width).toBeLessThanOrEqual(100);
  });

  test("newlines and empty paragraphs are kept", () => {
    const l = layout("a\n\nb\nc");
    expect(l.lines.map(lineText)).toEqual(["a", "", "b", "c"]);
  });

  test("trailing newlines are dropped", () => {
    expect(layout("a\n\n").lines.map(lineText)).toEqual(["a"]);
  });

  test("consecutive spaces are preserved inside a line", () => {
    expect(layout("a   b").lines.map(lineText)).toEqual(["a   b"]);
  });

  test("extremely long words / URLs break by grapheme", () => {
    const l = layout("x".repeat(25), 100);
    expect(l.lines.map(lineText)).toEqual([
      "x".repeat(10),
      "x".repeat(10),
      "x".repeat(5),
    ]);
  });

  test("emojis are never split across lines", () => {
    const fam = "👨‍👩‍👧‍👦";
    const l = layout(fam.repeat(12), 100);
    for (const line of l.lines) {
      expect(splitGraphemes(lineText(line)).every((g) => g === fam)).toBe(true);
    }
    expect(l.lines.map((x) => splitGraphemes(lineText(x)).length)).toEqual([
      10, 2,
    ]);
  });

  test("emoji graphemes get the emoji flag; text does not", () => {
    const l = layout("hola 😀");
    const pieces = l.lines[0]!.pieces;
    expect(pieces.find((p) => p.text === "😀")?.style.emoji).toBe(true);
    expect(
      pieces.find((p) => p.text.startsWith("hola"))?.style.emoji,
    ).toBeFalsy();
  });

  test("styled runs stay attached when wrapping", () => {
    const l = layout("aaaa *bbbb* cccc", 100);
    const styled = l.lines
      .flatMap((x) => x.pieces)
      .find((p) => p.text === "bbbb");
    expect(styled?.style.bold).toBe(true);
  });

  test("maxLines truncates with an ellipsis", () => {
    const l = layout("uno\ndos\ntres\ncuatro", 100, 2);
    expect(l.truncated).toBe(true);
    expect(l.lines.map(lineText)).toEqual(["uno", "dos…"]);
  });

  test("ellipsis fits inside the width", () => {
    const l = layout(`${"x".repeat(10)}\n${"y".repeat(10)}`, 100, 1);
    expect(lineText(l.lines[0]!)).toBe(`${"x".repeat(9)}…`);
    expect(l.lines[0]!.width).toBeLessThanOrEqual(100);
  });

  test("empty input gives a single empty line", () => {
    const l = layoutText([{ text: "", style: PLAIN_STYLE }], {
      maxWidth: 100,
      maxLines: 5,
      measure,
    });
    expect(l.lines).toHaveLength(1);
    expect(l.width).toBe(0);
  });
});
