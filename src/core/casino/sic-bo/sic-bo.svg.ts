import { CASINO_SVG_FONT, casinoSvgFontFaceCss } from "../svg-fonts";
import type { DieValue } from "./dice";

/** Pip centers in a 100×100 die face. */
const PIPS: Record<DieValue, ReadonlyArray<readonly [number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 22],
    [28, 50],
    [28, 78],
    [72, 22],
    [72, 50],
    [72, 78],
  ],
};

const DIE_PLACEMENTS = [
  { x: 168, y: 168, rotate: -14 },
  { x: 310, y: 148, rotate: 8 },
  { x: 448, y: 172, rotate: -6 },
] as const;

function renderDieFace(
  value: DieValue,
  x: number,
  y: number,
  rotate: number,
  id: number,
): string {
  const pips = PIPS[value]
    .map(
      ([px, py]) =>
        `<circle cx="${px}" cy="${py}" r="9" fill="#1a1a1a"/>`,
    )
    .join("");

  return `
    <g transform="translate(${x} ${y}) rotate(${rotate} 60 60)">
      <defs>
        <linearGradient id="dieGrad-${id}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="55%" stop-color="#f4f4f4"/>
          <stop offset="100%" stop-color="#d0d0d0"/>
        </linearGradient>
        <filter id="dieShadow-${id}" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="3" dy="5" stdDeviation="3.5" flood-color="#000" flood-opacity="0.5"/>
        </filter>
      </defs>
      <rect
        x="0" y="0" width="120" height="120" rx="18" ry="18"
        fill="url(#dieGrad-${id})"
        stroke="#bcbcbc"
        stroke-width="2"
        filter="url(#dieShadow-${id})"
      />
      <svg x="0" y="0" width="120" height="120" viewBox="0 0 100 100">
        ${pips}
      </svg>
    </g>
  `;
}

/**
 * Builds a Sic Bo–style SVG: green felt, circular bowl, three dice with pips.
 */
export function buildSicBoSvg(
  dice: readonly [DieValue, DieValue, DieValue],
): string {
  const diceMarkup = dice
    .map((value, i) => {
      const place = DIE_PLACEMENTS[i]!;
      return renderDieFace(value, place.x, place.y, place.rotate, i);
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480">
  ${casinoSvgFontFaceCss()}
  <defs>
    <radialGradient id="felt" cx="50%" cy="45%" r="65%">
      <stop offset="0%" stop-color="#0f7a3a"/>
      <stop offset="55%" stop-color="#0a5c2c"/>
      <stop offset="100%" stop-color="#063d1d"/>
    </radialGradient>
    <radialGradient id="bowl" cx="50%" cy="40%" r="55%">
      <stop offset="0%" stop-color="#2a2a2a"/>
      <stop offset="70%" stop-color="#141414"/>
      <stop offset="100%" stop-color="#050505"/>
    </radialGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#d4af37"/>
      <stop offset="45%" stop-color="#f0d78c"/>
      <stop offset="100%" stop-color="#8a6b1f"/>
    </linearGradient>
  </defs>

  <rect width="720" height="480" fill="url(#felt)"/>
  <rect x="24" y="24" width="672" height="432" rx="28" fill="none" stroke="#0b3d20" stroke-width="10"/>
  <rect x="40" y="40" width="640" height="400" rx="22" fill="none" stroke="#c9a227" stroke-width="3" opacity="0.55"/>

  <rect x="230" y="28" width="260" height="46" rx="10" fill="#082616" stroke="#d4af37" stroke-width="2"/>
  <text x="360" y="58" text-anchor="middle" font-family="${CASINO_SVG_FONT}" font-size="26" font-weight="700" fill="#f5e6a8" letter-spacing="4">SIC BO</text>

  <ellipse cx="360" cy="268" rx="250" ry="150" fill="url(#bowl)"/>
  <ellipse cx="360" cy="268" rx="250" ry="150" fill="none" stroke="url(#rim)" stroke-width="14"/>
  <ellipse cx="360" cy="268" rx="232" ry="136" fill="none" stroke="#3a3a3a" stroke-width="3" opacity="0.7"/>
  <ellipse cx="360" cy="220" rx="160" ry="40" fill="#ffffff" opacity="0.05"/>

  ${diceMarkup}

  <text x="360" y="450" text-anchor="middle" font-family="${CASINO_SVG_FONT}" font-size="16" fill="#cfe8d4" opacity="0.85">Shake · Roll · Fortune</text>
</svg>`;
}
