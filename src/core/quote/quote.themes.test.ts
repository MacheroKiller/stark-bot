import { describe, expect, test } from "bun:test";
import { nameColorFor, nameColorIndex, QUOTE_THEMES } from "./quote.themes";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

describe("quote themes", () => {
  test("name colour is deterministic per participant", () => {
    const id = "573001112233@s.whatsapp.net";
    const dark = QUOTE_THEMES.dark;
    expect(nameColorFor(id, dark)).toBe(nameColorFor(id, dark));
    // Same index in both themes: a person keeps "their" colour.
    expect(nameColorIndex(id, dark.nameColors.length)).toBe(
      nameColorIndex(id, QUOTE_THEMES.light.nameColors.length),
    );
  });

  test("different participants spread over the palette", () => {
    const used = new Set(
      Array.from({ length: 60 }, (_, i) =>
        nameColorFor(`57300${i}@s.whatsapp.net`, QUOTE_THEMES.dark),
      ),
    );
    expect(used.size).toBeGreaterThan(6);
  });

  test("anonymous uses the neutral colour", () => {
    expect(nameColorFor("x", QUOTE_THEMES.light, true)).toBe(
      QUOTE_THEMES.light.anonymousNameColor,
    );
  });

  test("palettes are index-aligned", () => {
    expect(QUOTE_THEMES.dark.nameColors.length).toBe(
      QUOTE_THEMES.light.nameColors.length,
    );
  });

  for (const theme of Object.values(QUOTE_THEMES)) {
    test(`${theme.name}: name colours have ≥ 3:1 contrast on the bubble`, () => {
      for (const color of theme.nameColors) {
        expect(contrast(color, theme.bubble)).toBeGreaterThanOrEqual(3);
      }
    });

    test(`${theme.name}: body text has ≥ 7:1 contrast`, () => {
      expect(contrast(theme.text, theme.bubble)).toBeGreaterThanOrEqual(7);
    });
  }
});
