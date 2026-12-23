/**
 * Renders Quote Sticker samples from made-up data, with no WhatsApp session.
 *
 *   bun run quote:preview            # → artifacts/quote-previews/
 *   bun run quote:preview <out-dir>
 *
 * Output is git-ignored (artifacts/).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { hasColorEmojiFont } from "../core/quote/quote.fonts";
import { renderQuotePng } from "../core/quote/quote.renderer";
import { quotePngToStickerWebp } from "../core/quote/quote.sticker";
import type {
  QuoteMessage,
  QuoteRenderOptions,
} from "../core/quote/quote.types";

const outDir = resolve(process.argv[2] ?? "artifacts/quote-previews");

/** Synthetic avatar: a gradient with a simple shape (no real person). */
async function fakeAvatar(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff9a5a"/><stop offset="1" stop-color="#8e44ad"/>
    </linearGradient></defs>
    <rect width="256" height="256" fill="url(#g)"/>
    <circle cx="128" cy="104" r="48" fill="#ffe0bd"/>
    <ellipse cx="128" cy="250" rx="90" ry="70" fill="#2c3e50"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Synthetic landscape photo. */
async function fakePhoto(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560">
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4facfe"/><stop offset="1" stop-color="#c2e9fb"/>
    </linearGradient></defs>
    <rect width="800" height="560" fill="url(#s)"/>
    <circle cx="640" cy="120" r="60" fill="#ffd56b"/>
    <polygon points="0,560 220,250 420,560" fill="#2d6a4f"/>
    <polygon points="250,560 520,200 800,560" fill="#40916c"/>
    <rect y="470" width="800" height="90" fill="#1b4332"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}

/** Synthetic sticker: a face on a transparent background. */
async function fakeSticker(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <circle cx="256" cy="256" r="230" fill="#ffd54f" stroke="#fff" stroke-width="16"/>
    <circle cx="176" cy="210" r="30" fill="#37474f"/>
    <circle cx="336" cy="210" r="30" fill="#37474f"/>
    <path d="M140 310 Q256 440 372 310 Z" fill="#c62828"/>
  </svg>`;
  return sharp(Buffer.from(svg)).webp().toBuffer();
}

const at = (h: number, m: number) => {
  // 14:32 in America/Bogota (UTC-5).
  const d = new Date(Date.UTC(2026, 11, 17, h + 5, m));
  return d;
};

async function main() {
  await mkdir(outDir, { recursive: true });
  const avatar = await fakeAvatar();
  const photo = await fakePhoto();
  const sticker = await fakeSticker();

  const carlos = {
    id: "573001112233@s.whatsapp.net",
    displayName: "Carlos",
    avatar,
  };
  const andres = {
    id: "573004445566@s.whatsapp.net",
    displayName: "Andrés Felipe",
  };
  const base = (over: Partial<QuoteMessage>): QuoteMessage => ({
    id: "PREVIEW",
    author: carlos,
    text: "",
    type: "text",
    timestamp: at(14, 32),
    ...over,
  });

  const cases: Array<{
    name: string;
    message: QuoteMessage;
    opts?: Partial<QuoteRenderOptions>;
  }> = [
    {
      name: "dark-short",
      message: base({
        text: "Yo nunca cometo errores, solo descubro nuevas funcionalidades",
      }),
    },
    {
      name: "light-short",
      message: base({
        text: "Yo nunca cometo errores, solo descubro nuevas funcionalidades",
      }),
      opts: { theme: "light" },
    },
    { name: "tiny", message: base({ text: "Ok 👍" }) },
    {
      name: "dark-long",
      message: base({
        text:
          "Bueno, les cuento: ayer intenté desplegar a producción un viernes a las 5 de la tarde, " +
          "todo iba perfecto hasta que alguien tocó la base de datos sin avisar. " +
          "Pasamos la noche entera revisando logs, reiniciando servicios y tomando café frío. " +
          "Al final era una variable de entorno mal escrita. Moraleja: nunca despliegues un viernes. " +
          "Y si lo haces, al menos deja el celular cargado y una pizza a mano porque la noche va a ser larga. " +
          "Repito, nunca despliegues un viernes, ni aunque el jefe insista. ".repeat(
            4,
          ),
      }),
    },
    {
      name: "multiline",
      message: base({
        text: "Lista para mañana:\n\n1. Pan\n2. Leche\n3. Café ☕\n\n   — con sangría y  espacios  dobles",
      }),
    },
    {
      name: "emojis",
      message: base({
        text: "Hoy se celebra 🎉🥳 en familia 👨‍👩‍👧‍👦 ❤️‍🔥 👍🏽👋🏿 🇨🇴🇦🇷🇪🇸 🏳️‍🌈 🏳️‍⚧️ 🧑🏻‍💻 1️⃣ ©",
      }),
    },
    {
      name: "formatted-text",
      message: base({
        text: "Esto es *negrita*, esto _cursiva_, esto ~tachado~ y esto ```monoespaciado```.\nCombinado: *_negrita cursiva_* y 2*3*4 queda literal.",
      }),
    },
    {
      name: "with-avatar",
      message: base({ text: "Mensaje con foto de perfil 📸" }),
    },
    {
      name: "with-username",
      message: base({
        author: { ...carlos, username: "carlitos_dev" },
        text: "Ahora también se ve mi @usuario 😎",
      }),
    },
    {
      name: "username-only",
      message: base({
        author: { id: "222222222222222@lid", displayName: "@solo_usuario" },
        text: "No tengo nombre conocido, solo @usuario",
      }),
      opts: { theme: "light" },
    },
    {
      name: "no-avatar",
      message: base({ author: andres, text: "Yo no tengo foto de perfil 🙈" }),
    },
    {
      name: "no-time",
      message: base({
        author: andres,
        text: "Mensaje sin hora conocida",
        timestamp: undefined,
      }),
    },
    {
      name: "anonymous",
      message: base({
        author: { id: "anonymous", displayName: "Anónimo", anonymous: true },
        text: "Nadie sabrá que fui yo 🤫",
      }),
    },
    {
      name: "nested-reply",
      message: base({
        text: "Apenas estoy empezando 😅",
        quotedMessage: base({
          id: "Q",
          author: andres,
          text: "¿Ya terminaste el *trabajo*? Lo necesito para hoy sin falta porque mañana es la entrega final",
        }),
      }),
      opts: { includeReply: true },
    },
    {
      name: "nested-reply-light",
      message: base({
        text: "Apenas estoy empezando.",
        quotedMessage: base({
          id: "Q",
          author: andres,
          text: "¿Ya terminaste el trabajo?",
        }),
      }),
      opts: { includeReply: true, theme: "light" },
    },
    {
      name: "reply-to-sticker",
      message: base({
        text: "Jajaja ese sticker es buenísimo",
        quotedMessage: base({
          id: "Q",
          author: andres,
          type: "sticker",
          attachment: { type: "sticker", data: sticker },
        }),
      }),
      opts: { includeReply: true },
    },
    {
      name: "reply-to-photo",
      message: base({
        text: "Xd",
        quotedMessage: base({
          id: "Q",
          author: andres,
          type: "image",
          attachment: { type: "image", data: photo },
        }),
      }),
      opts: { includeReply: true },
    },
    {
      name: "reply-to-photo-caption",
      message: base({
        text: "Qué belleza",
        quotedMessage: base({
          id: "Q",
          author: andres,
          type: "image",
          text: "Miren el paisaje de hoy, salimos muy temprano para alcanzar a verlo así",
          attachment: { type: "image", data: photo },
        }),
      }),
      opts: { includeReply: true },
    },
    {
      name: "sticker-with-reply",
      message: base({
        type: "sticker",
        attachment: { type: "sticker", data: sticker },
        quotedMessage: base({
          id: "Q",
          author: andres,
          text: "¿Ya terminaste el trabajo?",
        }),
      }),
      opts: { includeReply: true },
    },
    {
      name: "image-message",
      message: base({
        type: "image",
        text: "Miren el paisaje de hoy 🏞️",
        attachment: { type: "image", data: photo },
      }),
    },
    {
      name: "image-no-caption",
      message: base({
        type: "image",
        attachment: { type: "image", data: photo },
      }),
    },
    {
      name: "unicode",
      message: base({
        text: "Ñandú, café, crème brûlée — Ελληνικά, Русский, Українська, ½ ≠ ∞ → ✓ ©",
      }),
    },
    {
      name: "long-url",
      message: base({
        text: "Miren esto https://example.com/una/ruta/muy/larga/que/no/cabe/en/una/sola/linea?con=parametros&y=mas-parametros-todavia y @573004445566 me lo pasó",
        mentions: [{ user: "573004445566", displayName: "Andrés Felipe" }],
      }),
    },
    {
      name: "long-name",
      message: base({
        author: {
          id: "x@lid",
          displayName: "María Fernanda de los Ángeles Rodríguez Castillo ✨",
        },
        text: "hola",
      }),
    },
  ];

  for (const c of cases) {
    const opts: QuoteRenderOptions = {
      theme: "dark",
      includeReply: false,
      ...c.opts,
    };
    const png = await renderQuotePng(c.message, opts);
    const webp = await quotePngToStickerWebp(png);
    await writeFile(join(outDir, `${c.name}.png`), png);
    await writeFile(join(outDir, `${c.name}.webp`), webp);
    const meta = await sharp(webp).metadata();
    console.log(
      `${c.name.padEnd(20)} png ${(png.length / 1024).toFixed(0).padStart(4)} KB · webp ${meta.width}×${meta.height} ${(webp.length / 1024).toFixed(0).padStart(3)} KB`,
    );
  }

  if (!hasColorEmojiFont()) {
    console.warn("⚠️  No colour emoji font found: emojis render monochrome.");
  }
  console.log(`\n${cases.length} samples → ${outDir}`);
}

await main();
