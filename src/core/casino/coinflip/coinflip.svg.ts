import { CASINO_SVG_FONT, casinoSvgFontFaceCss } from "../svg-fonts";
import type { CoinSide } from "./coin";

export const COINFLIP_SVG_WIDTH = 320;
export const COINFLIP_SVG_HEIGHT = 360;

const CX = COINFLIP_SVG_WIDTH / 2;
const COIN_R = 78;

export type CoinflipFramePose = {
  /** Degrees of tumble around the horizontal axis (0 = head face-on). */
  flipAngleDeg: number;
  /** Vertical center of the coin. */
  centerY: number;
};

function faceForAngle(flipAngleDeg: number): CoinSide {
  // cos > 0 → head (even half-turns); cos < 0 → tail.
  const rad = (flipAngleDeg * Math.PI) / 180;
  return Math.cos(rad) >= 0 ? "head" : "tail";
}

function coinFaceMarkup(side: CoinSide, scaleY: number): string {
  const absScale = Math.max(0.04, Math.abs(scaleY));
  const label = side === "head" ? "HEAD" : "TAIL";
  const accent = side === "head" ? "#1a3a6b" : "#5a1a1a";
  const glyph = side === "head" ? "H" : "T";

  // Edge-on: thin gold slab.
  if (absScale < 0.12) {
    return `
      <ellipse cx="0" cy="0" rx="${COIN_R}" ry="${(COIN_R * absScale).toFixed(2)}"
        fill="#c9a227" stroke="#8a6b1f" stroke-width="3"/>
    `;
  }

  return `
    <ellipse cx="0" cy="0" rx="${COIN_R}" ry="${(COIN_R * absScale).toFixed(2)}"
      fill="url(#coinFace)" stroke="#8a6b1f" stroke-width="4"/>
    <ellipse cx="0" cy="0" rx="${(COIN_R * 0.78).toFixed(2)}" ry="${(COIN_R * 0.78 * absScale).toFixed(2)}"
      fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.85"/>
    <text x="0" y="${(-6 * absScale).toFixed(2)}" text-anchor="middle" dominant-baseline="middle"
      font-family="${CASINO_SVG_FONT}" font-size="${(42 * absScale).toFixed(2)}"
      font-weight="700" fill="${accent}">${glyph}</text>
    <text x="0" y="${(28 * absScale).toFixed(2)}" text-anchor="middle" dominant-baseline="middle"
      font-family="${CASINO_SVG_FONT}" font-size="${(11 * absScale).toFixed(2)}"
      font-weight="700" letter-spacing="2" fill="#5c4a12">${label}</text>
  `;
}

/**
 * Builds one coinflip frame. `flipAngleDeg` tumbles the coin (scaleY = cos);
 * `centerY` places it on the toss arc.
 */
export function buildCoinflipSvg(pose: CoinflipFramePose): string {
  const rad = (pose.flipAngleDeg * Math.PI) / 180;
  const scaleY = Math.cos(rad);
  const side = faceForAngle(pose.flipAngleDeg);
  const shadowScale = 0.55 + 0.45 * (pose.centerY / (COINFLIP_SVG_HEIGHT - 40));
  const shadowRy = Math.max(4, 14 * Math.abs(scaleY) * shadowScale);
  const shadowRx = COIN_R * (0.7 + 0.3 * Math.abs(scaleY));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${COINFLIP_SVG_WIDTH}" height="${COINFLIP_SVG_HEIGHT}" viewBox="0 0 ${COINFLIP_SVG_WIDTH} ${COINFLIP_SVG_HEIGHT}">
  ${casinoSvgFontFaceCss()}
  <defs>
    <radialGradient id="felt" cx="50%" cy="40%" r="75%">
      <stop offset="0%" stop-color="#0f6b34"/>
      <stop offset="100%" stop-color="#063d1d"/>
    </radialGradient>
    <radialGradient id="coinFace" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#f0d78c"/>
      <stop offset="55%" stop-color="#d4af37"/>
      <stop offset="100%" stop-color="#8a6b1f"/>
    </radialGradient>
  </defs>

  <rect width="${COINFLIP_SVG_WIDTH}" height="${COINFLIP_SVG_HEIGHT}" fill="url(#felt)"/>

  <!-- Ground shadow (shrinks when coin is high) -->
  <ellipse cx="${CX}" cy="${COINFLIP_SVG_HEIGHT - 36}"
    rx="${shadowRx.toFixed(2)}" ry="${shadowRy.toFixed(2)}"
    fill="#000" opacity="${(0.22 * shadowScale).toFixed(3)}"/>

  <g transform="translate(${CX} ${pose.centerY.toFixed(2)})">
    ${coinFaceMarkup(side, scaleY)}
  </g>

  <text x="${CX}" y="${COINFLIP_SVG_HEIGHT - 14}" text-anchor="middle"
    font-family="${CASINO_SVG_FONT}" font-size="13" fill="#cfe8d4" opacity="0.9"
    letter-spacing="3">COINFLIP</text>
</svg>`;
}

/** Which face is visible for a given tumble angle (for tests). */
export function visibleSideAtAngle(flipAngleDeg: number): CoinSide {
  return faceForAngle(flipAngleDeg);
}
