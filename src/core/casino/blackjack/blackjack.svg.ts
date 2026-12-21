import { CASINO_SVG_FONT, casinoSvgFontFaceCss } from "../svg-fonts";
import type { Card } from "./cards";

export const BLACKJACK_SVG_WIDTH = 640;
export const BLACKJACK_SVG_HEIGHT = 360;

const CARD_W = 84;
const CARD_H = 120;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function suitGlyph(card: Card): string {
  if (card.suit === "hearts") return "♥";
  if (card.suit === "diamonds") return "♦";
  if (card.suit === "clubs") return "♣";
  return "♠";
}

function suitColor(card: Card): string {
  return card.suit === "hearts" || card.suit === "diamonds"
    ? "#c0392b"
    : "#1c1c1c";
}

function cardSvg(
  card: Card | null,
  x: number,
  y: number,
  faceUp: boolean,
): string {
  if (!faceUp || !card) {
    return `
      <g transform="translate(${x} ${y})">
        <rect width="${CARD_W}" height="${CARD_H}" rx="8" fill="#1d3557" stroke="#f4f1ea" stroke-width="3"/>
        <rect x="8" y="8" width="${CARD_W - 16}" height="${CARD_H - 16}" rx="5" fill="#274472"/>
        <text x="${CARD_W / 2}" y="${CARD_H / 2 + 8}" text-anchor="middle" font-size="28" fill="#f4d35e" font-family="${CASINO_SVG_FONT}" font-weight="700">BJ</text>
      </g>
    `;
  }

  const color = suitColor(card);
  const rank = escapeXml(card.rank);
  const glyph = suitGlyph(card);

  return `
    <g transform="translate(${x} ${y})">
      <rect width="${CARD_W}" height="${CARD_H}" rx="8" fill="#fffaf2" stroke="#d9d0c1" stroke-width="2"/>
      <text x="10" y="24" font-size="18" fill="${color}" font-family="${CASINO_SVG_FONT}" font-weight="700">${rank}</text>
      <text x="${CARD_W / 2}" y="${CARD_H / 2 + 12}" text-anchor="middle" font-size="34" fill="${color}" font-family="${CASINO_SVG_FONT}">${glyph}</text>
      <text x="${CARD_W - 10}" y="${CARD_H - 12}" text-anchor="end" font-size="18" fill="${color}" font-family="${CASINO_SVG_FONT}" font-weight="700">${rank}</text>
    </g>
  `;
}

export type BlackjackTableView = {
  cards: readonly Card[];
  /** When true, the first card is drawn face down. */
  hideHole: boolean;
  title: string;
};

export function buildBlackjackSvg(view: BlackjackTableView): string {
  const count = Math.max(view.cards.length, 1);
  const gap = 16;
  const totalW = count * CARD_W + (count - 1) * gap;
  const startX = Math.max(24, (BLACKJACK_SVG_WIDTH - totalW) / 2);
  const y = 130;

  const cards = view.cards
    .map((card, index) =>
      cardSvg(
        card,
        startX + index * (CARD_W + gap),
        y,
        !(view.hideHole && index === 0),
      ),
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${BLACKJACK_SVG_WIDTH}" height="${BLACKJACK_SVG_HEIGHT}" viewBox="0 0 ${BLACKJACK_SVG_WIDTH} ${BLACKJACK_SVG_HEIGHT}">
  ${casinoSvgFontFaceCss()}
  <rect width="100%" height="100%" fill="#0b6b3a"/>
  <rect x="16" y="16" width="${BLACKJACK_SVG_WIDTH - 32}" height="${BLACKJACK_SVG_HEIGHT - 32}" rx="18" fill="#0e7a43" stroke="#d4af37" stroke-width="4"/>
  <text x="${BLACKJACK_SVG_WIDTH / 2}" y="72" text-anchor="middle" font-size="28" fill="#f7f1d8" font-family="${CASINO_SVG_FONT}" font-weight="700">${escapeXml(view.title)}</text>
  ${cards}
</svg>`;
}
