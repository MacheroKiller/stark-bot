import { describe, expect, test } from "bun:test";
import {
  formatWhatsAppText,
  isEmojiGrapheme,
  splitGraphemes,
  stripWhatsAppMarkup,
  truncateGraphemes,
  type StyledRun,
} from "./text-format";

const simplify = (runs: StyledRun[]) =>
  runs.map((r) => {
    const flags = [
      r.style.bold && "b",
      r.style.italic && "i",
      r.style.strike && "s",
      r.style.mono && "m",
      r.style.kind !== "text" && r.style.kind,
    ].filter(Boolean);
    return flags.length ? `${r.text}[${flags.join(",")}]` : r.text;
  });

describe("formatWhatsAppText", () => {
  test("bold, italic, strike and monospace without delimiters", () => {
    expect(simplify(formatWhatsAppText("a *b* _c_ ~d~ ```e``` `f`"))).toEqual([
      "a ",
      "b[b]",
      " ",
      "c[i]",
      " ",
      "d[s]",
      " ",
      "e[m]",
      " ",
      "f[m]",
    ]);
  });

  test("nested styles", () => {
    expect(simplify(formatWhatsAppText("*_hola_*"))).toEqual(["hola[b,i]"]);
  });

  test("markers inside words or numbers stay literal", () => {
    expect(simplify(formatWhatsAppText("2*3*4 snake_case_name a*b"))).toEqual([
      "2*3*4 snake_case_name a*b",
    ]);
  });

  test("markers need non-space content next to them", () => {
    expect(simplify(formatWhatsAppText("* no * y _ tampoco _"))).toEqual([
      "* no * y _ tampoco _",
    ]);
  });

  test("markers do not span lines (except ```)", () => {
    expect(simplify(formatWhatsAppText("*uno\ndos*"))).toEqual(["*uno\ndos*"]);
    expect(simplify(formatWhatsAppText("```uno\ndos```"))).toEqual([
      "uno\ndos[m]",
    ]);
  });

  test("punctuation can surround markers", () => {
    expect(simplify(formatWhatsAppText("(*ojo*).")).slice(0, 3)).toEqual([
      "(",
      "ojo[b]",
      ").",
    ]);
  });

  test("monospace content is not parsed", () => {
    expect(simplify(formatWhatsAppText("```*no bold*```"))).toEqual([
      "*no bold*[m]",
    ]);
  });

  test("URLs become links without trailing punctuation", () => {
    expect(
      simplify(
        formatWhatsAppText("mirá https://example.com/a?b=1, y www.test.org."),
      ),
    ).toEqual([
      "mirá ",
      "https://example.com/a?b=1[link]",
      ", y ",
      "www.test.org[link]",
      ".",
    ]);
  });

  test("mentions are replaced by the display name", () => {
    const runs = formatWhatsAppText("hola @573001112233 y @999", [
      { user: "573001112233", displayName: "Andrés" },
    ]);
    expect(simplify(runs)).toEqual(["hola ", "@Andrés[mention]", " y @999"]);
  });

  test("mentions resolved to an @username are not doubled", () => {
    const runs = formatWhatsAppText("hola @111111111111111", [
      { user: "111111111111111", displayName: "@carlitos" },
    ]);
    expect(simplify(runs)).toEqual(["hola ", "@carlitos[mention]"]);
  });

  test("unlisted @numbers and phone numbers stay plain", () => {
    expect(
      simplify(formatWhatsAppText("llamá al +57 300 111 2233 o @573001112233")),
    ).toEqual(["llamá al +57 300 111 2233 o @573001112233"]);
  });

  test("stripWhatsAppMarkup", () => {
    expect(stripWhatsAppMarkup("*hola* _mundo_")).toBe("hola mundo");
  });
});

describe("graphemes", () => {
  test("compound emojis count as one grapheme", () => {
    expect(splitGraphemes("👨‍👩‍👧‍👦🇨🇴👍🏽")).toEqual(["👨‍👩‍👧‍👦", "🇨🇴", "👍🏽"]);
  });

  test("truncation never splits an emoji", () => {
    expect(truncateGraphemes("ab👨‍👩‍👧‍👦cd", 3)).toBe("ab👨‍👩‍👧‍👦…");
    expect(truncateGraphemes("corto", 10)).toBe("corto");
  });

  test("emoji detection", () => {
    for (const e of ["😀", "👍🏽", "🇨🇴", "❤️", "1️⃣", "🏳️‍🌈"]) {
      expect(isEmojiGrapheme(e)).toBe(true);
    }
    for (const t of ["a", "ñ", "1", "©", "→", "語"]) {
      expect(isEmojiGrapheme(t)).toBe(false);
    }
  });
});
