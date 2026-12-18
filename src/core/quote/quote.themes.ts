import type { QuoteThemeName } from "./quote.types";

export interface QuoteTheme {
  name: QuoteThemeName;
  bubble: string;
  text: string;
  timestamp: string;
  link: string;
  /** Inner reply block background. */
  replyBackground: string;
  replyText: string;
  /** Default avatar (silhouette) colours. */
  avatarBackground: string;
  avatarForeground: string;
  /** Author name colours, picked deterministically per participant. */
  nameColors: readonly string[];
  /** Used for the anonymous author. */
  anonymousNameColor: string;
}

/**
 * Colours sampled from WhatsApp (Android / Web, 2024–2026 UI). The name
 * palettes are WhatsApp-like and checked for ≥ 3:1 contrast against their
 * bubble (see quote.themes.test.ts).
 */
export const QUOTE_THEMES: Record<QuoteThemeName, QuoteTheme> = {
  dark: {
    name: "dark",
    bubble: "#202C33",
    text: "#E9EDEF",
    timestamp: "#8696A0",
    link: "#53BDEB",
    replyBackground: "#1A2329",
    replyText: "#AEBAC1",
    avatarBackground: "#6A7175",
    avatarForeground: "#CFD4D6",
    nameColors: [
      "#53BDEB",
      "#FC9775",
      "#FFD279",
      "#06CF9C",
      "#A5B337",
      "#FF72A1",
      "#7F66FF",
      "#E26AB6",
      "#25D366",
      "#FA6533",
      "#5FA0FF",
      "#DFA2FF",
    ],
    anonymousNameColor: "#8696A0",
  },
  light: {
    name: "light",
    bubble: "#FFFFFF",
    text: "#111B21",
    timestamp: "#667781",
    link: "#027EB5",
    replyBackground: "#F0F2F5",
    replyText: "#54656F",
    avatarBackground: "#DFE5E7",
    avatarForeground: "#FFFFFF",
    nameColors: [
      "#1F7AEC",
      "#C4532D",
      "#A16E00",
      "#008069",
      "#5F7600",
      "#D42A66",
      "#7F66FF",
      "#B4377F",
      "#028A2E",
      "#C9411C",
      "#3B6FD9",
      "#9C4FC4",
    ],
    anonymousNameColor: "#667781",
  },
};

export function getQuoteTheme(name: QuoteThemeName): QuoteTheme {
  return QUOTE_THEMES[name];
}

/** FNV-1a: tiny, stable across runs and platforms. */
function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Same participant → same palette index in every sticker and in both
 * themes (palettes are index-aligned).
 */
export function nameColorIndex(authorId: string, paletteSize: number): number {
  return hashString(authorId) % paletteSize;
}

export function nameColorFor(
  authorId: string,
  theme: QuoteTheme,
  anonymous = false,
): string {
  if (anonymous) return theme.anonymousNameColor;
  const index = nameColorIndex(authorId, theme.nameColors.length);
  return theme.nameColors[index] ?? theme.nameColors[0]!;
}
