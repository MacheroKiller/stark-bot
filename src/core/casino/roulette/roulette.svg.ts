import { CASINO_SVG_FONT, casinoSvgFontFaceCss } from "../svg-fonts";
import {
  EUROPEAN_ORDER,
  POCKET_COUNT,
  SECTOR_DEGREES,
  pocketColor,
} from "./wheel";

export const ROULETTE_SVG_SIZE = 400;

const CX = ROULETTE_SVG_SIZE / 2;
const CY = ROULETTE_SVG_SIZE / 2;
const OUTER_R = 168;
const INNER_R = 72;
const LABEL_R = (OUTER_R + INNER_R) / 2;

function sectorPath(i: number): string {
  const a0 = ((i * SECTOR_DEGREES - 90) * Math.PI) / 180;
  const a1 = (((i + 1) * SECTOR_DEGREES - 90) * Math.PI) / 180;
  const x0 = CX + OUTER_R * Math.cos(a0);
  const y0 = CY + OUTER_R * Math.sin(a0);
  const x1 = CX + OUTER_R * Math.cos(a1);
  const y1 = CY + OUTER_R * Math.sin(a1);
  const xi0 = CX + INNER_R * Math.cos(a0);
  const yi0 = CY + INNER_R * Math.sin(a0);
  const xi1 = CX + INNER_R * Math.cos(a1);
  const yi1 = CY + INNER_R * Math.sin(a1);
  return [
    `M ${xi0.toFixed(2)} ${yi0.toFixed(2)}`,
    `L ${x0.toFixed(2)} ${y0.toFixed(2)}`,
    `A ${OUTER_R} ${OUTER_R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `L ${xi1.toFixed(2)} ${yi1.toFixed(2)}`,
    `A ${INNER_R} ${INNER_R} 0 0 0 ${xi0.toFixed(2)} ${yi0.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function pocketFill(n: number): string {
  const color = pocketColor(n);
  if (color === "green") return "#0a7a3a";
  if (color === "red") return "#c41e3a";
  return "#1a1a1a";
}

/**
 * Builds one roulette frame. `rotationDegrees` rotates the wheel clockwise;
 * the pointer stays fixed at the top.
 */
export function buildRouletteSvg(rotationDegrees: number): string {
  const pockets = EUROPEAN_ORDER.map((n, i) => {
    const mid = ((i + 0.5) * SECTOR_DEGREES - 90) * (Math.PI / 180);
    const lx = CX + LABEL_R * Math.cos(mid);
    const ly = CY + LABEL_R * Math.sin(mid);
    const labelRot = (i + 0.5) * SECTOR_DEGREES;
    return `
      <path d="${sectorPath(i)}" fill="${pocketFill(n)}" stroke="#d4af37" stroke-width="1"/>
      <text
        x="${lx.toFixed(2)}" y="${ly.toFixed(2)}"
        transform="rotate(${labelRot.toFixed(2)} ${lx.toFixed(2)} ${ly.toFixed(2)})"
        text-anchor="middle" dominant-baseline="middle"
        font-family="${CASINO_SVG_FONT}" font-size="11" font-weight="700"
        fill="#f5f5f5"
      >${n}</text>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${ROULETTE_SVG_SIZE}" height="${ROULETTE_SVG_SIZE}" viewBox="0 0 ${ROULETTE_SVG_SIZE} ${ROULETTE_SVG_SIZE}">
  ${casinoSvgFontFaceCss()}
  <defs>
    <radialGradient id="felt" cx="50%" cy="45%" r="70%">
      <stop offset="0%" stop-color="#0f6b34"/>
      <stop offset="100%" stop-color="#063d1d"/>
    </radialGradient>
    <radialGradient id="hub" cx="40%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#f0d78c"/>
      <stop offset="100%" stop-color="#8a6b1f"/>
    </radialGradient>
  </defs>

  <rect width="${ROULETTE_SVG_SIZE}" height="${ROULETTE_SVG_SIZE}" fill="url(#felt)"/>

  <g transform="rotate(${rotationDegrees.toFixed(3)} ${CX} ${CY})">
    <circle cx="${CX}" cy="${CY}" r="${OUTER_R + 10}" fill="none" stroke="#d4af37" stroke-width="12"/>
    <circle cx="${CX}" cy="${CY}" r="${OUTER_R + 3}" fill="none" stroke="#8a6b1f" stroke-width="2"/>
    ${pockets}
    <circle cx="${CX}" cy="${CY}" r="${INNER_R - 2}" fill="url(#hub)" stroke="#5c4a12" stroke-width="2"/>
    <circle cx="${CX}" cy="${CY}" r="18" fill="#2a2a2a"/>
  </g>

  <!-- Fixed pointer at top -->
  <polygon points="${CX - 10},28 ${CX + 10},28 ${CX},52" fill="#f5e6a8" stroke="#8a6b1f" stroke-width="2"/>
  <circle cx="${CX}" cy="58" r="7" fill="#f8f8f8" stroke="#333" stroke-width="1.5"/>

  <text x="${CX}" y="${ROULETTE_SVG_SIZE - 18}" text-anchor="middle"
    font-family="${CASINO_SVG_FONT}" font-size="14" fill="#cfe8d4" opacity="0.9"
    letter-spacing="3">ROULETTE</text>
</svg>`;
}

export { POCKET_COUNT, SECTOR_DEGREES };
