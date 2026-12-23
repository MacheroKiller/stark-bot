import { QUOTE_CONFIG } from "./quote.config";
import type { QuoteCommandOptions } from "./quote.types";

/** Accepted words (Spanish aliases included) → effect. */
const OPTION_ALIASES: Record<string, (o: QuoteCommandOptions) => void> = {
  dark: (o) => (o.theme = "dark"),
  oscuro: (o) => (o.theme = "dark"),
  light: (o) => (o.theme = "light"),
  claro: (o) => (o.theme = "light"),
  anonymous: (o) => (o.anonymous = true),
  anon: (o) => (o.anonymous = true),
  anonimo: (o) => (o.anonymous = true),
  anónimo: (o) => (o.anonymous = true),
  image: (o) => (o.output = "image"),
  img: (o) => (o.output = "image"),
  png: (o) => (o.output = "image"),
  imagen: (o) => (o.output = "image"),
  reply: (o) => (o.includeReply = true),
  respuesta: (o) => (o.includeReply = true),
  help: (o) => (o.help = true),
  ayuda: (o) => (o.help = true),
};

export const QUOTE_OPTION_WORDS = Object.keys(OPTION_ALIASES);

export type ParsedQuoteOptions =
  { ok: true; options: QuoteCommandOptions } | { ok: false; invalid: string[] };

export function defaultQuoteOptions(): QuoteCommandOptions {
  return {
    theme: QUOTE_CONFIG.defaultTheme,
    anonymous: false,
    output: "sticker",
    includeReply: false,
    help: false,
  };
}

/**
 * Parses everything after `/quote` or `/q`. Order does not matter and
 * options combine (`/q light anonymous image`); when both themes are given,
 * the last one wins. Unknown words are reported instead of silently ignored.
 */
export function parseQuoteOptions(message: string): ParsedQuoteOptions {
  const [, ...args] = message.trim().split(/\s+/);
  const options = defaultQuoteOptions();
  const invalid: string[] = [];

  for (const raw of args) {
    const word = raw.toLowerCase();
    if (!word) continue;
    const apply = OPTION_ALIASES[word];
    if (apply) apply(options);
    else invalid.push(raw);
  }

  if (invalid.length > 0) return { ok: false, invalid };
  return { ok: true, options };
}

export const QUOTE_HELP_TEXT = [
  "💬 *Quote Stickers*",
  "Respondé a un mensaje con `/q` y lo convierto en sticker, como una captura de WhatsApp.",
  "",
  "*Opciones* (se pueden combinar):",
  "`/q` — sticker en tema oscuro",
  "`/q dark` · `/q light` — tema oscuro o claro",
  "`/q anonymous` — oculta nombre y foto del autor",
  "`/q image` — imagen PNG en vez de sticker",
  "`/q reply` — incluye el mensaje al que respondía",
  "`/q help` — esta ayuda",
  "",
  "*Ejemplos:*",
  "`/q light image`",
  "`/q dark anonymous`",
  "`/q dark reply`",
  "",
  "_`/quote` funciona igual que `/q`._",
].join("\n");

export function invalidQuoteOptionsText(invalid: string[]): string {
  const list = invalid.map((w) => `\`${w}\``).join(", ");
  return [
    `⚠️ Opción no válida: ${list}.`,
    "Opciones: `dark`, `light`, `anonymous`, `image`, `reply`, `help`.",
    "Ejemplo: `/q light anonymous`",
  ].join("\n");
}

export const QUOTE_NO_REPLY_TEXT = [
  "↩️ Respondé al mensaje que querés citar con `/q`.",
  "Ejemplo: mantené presionado un mensaje → *Responder* → escribí `/q`.",
  "Más opciones: `/q help`",
].join("\n");

export const QUOTE_EMPTY_TEXT =
  "⚠️ Ese mensaje no tiene contenido compatible. Funciona con mensajes de texto, imágenes y stickers (menos algunos animados).";

export const QUOTE_RENDER_ERROR_TEXT =
  "⚠️ No pude generar la cita. Intentá de nuevo en un momento.";

export const QUOTE_BUSY_TEXT =
  "⏳ Estoy generando muchas citas a la vez. Probá de nuevo en unos segundos.";
