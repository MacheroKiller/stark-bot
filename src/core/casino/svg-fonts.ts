import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Bundled DejaVu fonts for Sharp/librsvg SVG → PNG.
 * System fonts (Georgia/Arial) are often missing in Docker → tofu □ glyphs.
 */
const FONTS_DIR = join(import.meta.dir, "../../../assets/fonts");

export const CASINO_SVG_FONT = "CasinoSans, DejaVu Sans, sans-serif";

let cachedFontFaceCss: string | null = null;

/** Inject inside each SVG so text renders without relying on host fonts. */
export function casinoSvgFontFaceCss(): string {
  if (cachedFontFaceCss) return cachedFontFaceCss;

  const regular = readFileSync(join(FONTS_DIR, "DejaVuSans.ttf")).toString(
    "base64",
  );
  const bold = readFileSync(join(FONTS_DIR, "DejaVuSans-Bold.ttf")).toString(
    "base64",
  );

  cachedFontFaceCss = `<defs>
  <style type="text/css"><![CDATA[
    @font-face {
      font-family: 'CasinoSans';
      font-weight: 400;
      src: url('data:font/ttf;base64,${regular}') format('truetype');
    }
    @font-face {
      font-family: 'CasinoSans';
      font-weight: 700;
      src: url('data:font/ttf;base64,${bold}') format('truetype');
    }
  ]]></style>
</defs>`;

  return cachedFontFaceCss;
}
