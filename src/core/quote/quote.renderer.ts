import {
  createCanvas,
  loadImage,
  type Image,
  type SKRSContext2D,
} from "@napi-rs/canvas";
import sharp from "sharp";
import { QUOTE_CONFIG } from "./quote.config";
import { ensureQuoteFonts, quoteFont } from "./quote.fonts";
import { getQuoteTheme, nameColorFor, type QuoteTheme } from "./quote.themes";
import type { QuoteMessage, QuoteRenderOptions } from "./quote.types";
import {
  formatWhatsAppText,
  PLAIN_STYLE,
  splitGraphemes,
  stripWhatsAppMarkup,
  truncateGraphemes,
  type TextStyle,
} from "./text-format";
import { layoutText, type MeasureFn, type TextLayout } from "./text-layout";

/**
 * Draws a normalized {@link QuoteMessage} as a cropped WhatsApp incoming
 * bubble (avatar + tail + name + text + time) on a transparent canvas.
 * Knows nothing about Baileys.
 *
 * All sizes below are logical px; the canvas is scaled by
 * `QUOTE_CONFIG.renderScale` for a crisp result.
 */

const M = {
  margin: 4,
  avatar: 36,
  avatarGap: 6,
  tail: 8,
  radius: 7.5,
  padX: 9,
  padTop: 6,
  padBottom: 7,
  contentMaxWidth: 300,
  minBubbleWidth: 72,
  nameSize: 14,
  usernameSize: 13,
  usernameGap: 7,
  nameLine: 20,
  textSize: 15.5,
  textLine: 21,
  timeSize: 11,
  timeLine: 15,
  timeGap: 10,
  replySize: 13.5,
  replyNameSize: 13,
  replyLine: 18,
  replyPadX: 10,
  replyPadY: 6,
  replyBar: 4,
  replyRadius: 6,
  replyGap: 4,
  imageInset: 3,
  imageGap: 4,
  // contentMaxWidth + 2·padX − 2·imageInset: the image fills a full-width bubble.
  imageMaxWidth: 312,
  imageMinHeight: 90,
  imageMaxHeight: 340,
  imageRadius: 6,
  stickerSize: 160,
  replySticker: 96,
  replyStickerGap: 4,
  replyPhotoWidth: 48,
} as const;

/** Shown in the reply block when the message had no text. */
const REPLY_LABELS: Record<QuoteMessage["type"], string> = {
  text: "",
  image: "📷 Foto",
  sticker: "💟 Sticker",
};

interface ReplyLayout {
  name: string;
  color: string;
  text: TextLayout;
  /** What was replied to: a photo at the right edge, a sticker under the name. */
  thumb: ImageLayout | null;
  width: number;
  height: number;
}

interface ImageLayout {
  image: Image;
  width: number;
  height: number;
  /** Drawn as is, without rounded corners or a time overlay. */
  sticker?: boolean;
}

interface BubbleLayout {
  name: string;
  nameColor: string;
  nameWidth: number;
  /** "@username" shown in grey after the name (never in anonymous mode). */
  usernameLabel: string | null;
  reply: ReplyLayout | null;
  image: ImageLayout | null;
  text: TextLayout | null;
  time: string | null;
  timeWidth: number;
  /** Time sits on the last text line instead of its own row. */
  timeInline: boolean;
  /** Time drawn over the image (image without caption). */
  timeOnImage: boolean;
  width: number;
  height: number;
}

const timeFormatter = new Intl.DateTimeFormat("es-CO", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: QUOTE_CONFIG.timeZone,
});

export function formatQuoteTime(date: Date | undefined): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  return timeFormatter.format(date);
}

function textFont(style: TextStyle, size: number): string {
  return quoteFont(size, {
    bold: style.bold,
    italic: style.italic,
    mono: style.mono,
    emoji: style.emoji,
  });
}

const emojiFormCache = new Map<string, string>();

/**
 * Noto Color Emoji composes some ZWJ sequences only with VS16 (🏳️‍🌈) and
 * others only without it (🏳‍⚧). Keep whichever spelling the font turns into
 * a single glyph, i.e. the narrower one.
 */
function bestEmojiForm(ctx: SKRSContext2D, grapheme: string): string {
  if (!grapheme.includes("\uFE0F")) return grapheme;
  const cached = emojiFormCache.get(grapheme);
  if (cached !== undefined) return cached;
  const stripped = grapheme.replace(/\uFE0F/g, "");
  ctx.font = quoteFont(32, { emoji: true });
  const best =
    ctx.measureText(stripped).width < ctx.measureText(grapheme).width - 1
      ? stripped
      : grapheme;
  if (emojiFormCache.size < 2000) emojiFormCache.set(grapheme, best);
  return best;
}

function emojiText(ctx: SKRSContext2D, text: string, style: TextStyle): string {
  if (!style.emoji) return text;
  return splitGraphemes(text)
    .map((g) => bestEmojiForm(ctx, g))
    .join("");
}

function makeMeasure(ctx: SKRSContext2D, size: number): MeasureFn {
  const cache = new Map<string, number>();
  return (rawText, style) => {
    const text = emojiText(ctx, rawText, style);
    const font = textFont(style, size);
    const key = `${font}\u0000${text}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    ctx.font = font;
    const width = ctx.measureText(text).width;
    cache.set(key, width);
    return width;
  };
}

/** Square-crops and normalizes an avatar; null when it is not a valid image. */
async function loadAvatar(
  data: Buffer | undefined,
  px: number,
): Promise<Image | null> {
  if (!data?.length) return null;
  try {
    const png = await sharp(data, { limitInputPixels: 4096 * 4096 })
      .rotate()
      .resize(px, px, { fit: "cover" })
      .png()
      .toBuffer();
    return await loadImage(png);
  } catch {
    return null;
  }
}

async function loadAttachment(
  data: Buffer | undefined,
  scale: number,
): Promise<ImageLayout | null> {
  if (!data?.length) return null;
  try {
    const meta = await sharp(data, {
      limitInputPixels: 8192 * 8192,
    }).metadata();
    const srcW = meta.autoOrient?.width ?? meta.width ?? 0;
    const srcH = meta.autoOrient?.height ?? meta.height ?? 0;
    if (!srcW || !srcH) return null;

    const width = M.imageMaxWidth;
    const natural = (width * srcH) / srcW;
    const height = Math.round(
      Math.min(M.imageMaxHeight, Math.max(M.imageMinHeight, natural)),
    );
    // Aspect ratio is kept; only extreme panoramas / tall shots get cropped
    // (like WhatsApp's own thumbnails), never stretched.
    const png = await sharp(data, { limitInputPixels: 8192 * 8192 })
      .rotate()
      .resize(Math.round(width * scale), Math.round(height * scale), {
        fit: "cover",
      })
      .png()
      .toBuffer();
    return { image: await loadImage(png), width, height };
  } catch {
    return null;
  }
}

/** Fits a sticker (first frame if animated) inside a `box` square. */
async function loadStickerImage(
  data: Buffer | undefined,
  box: number,
  scale: number,
): Promise<ImageLayout | null> {
  if (!data?.length) return null;
  try {
    const { data: png, info } = await sharp(data, {
      limitInputPixels: 4096 * 4096,
    })
      .resize(Math.round(box * scale), Math.round(box * scale), {
        fit: "inside",
      })
      .png()
      .toBuffer({ resolveWithObject: true });
    return {
      image: await loadImage(png),
      width: info.width / scale,
      height: info.height / scale,
      sticker: true,
    };
  } catch {
    return null;
  }
}

/** Reply photo, cropped to fill the right edge of the tallest reply block. */
async function loadReplyPhoto(
  data: Buffer,
  scale: number,
): Promise<ImageLayout | null> {
  const width = M.replyPhotoWidth;
  const height =
    M.replyPadY * 2 + M.replyLine * (1 + QUOTE_CONFIG.maxReplyLines);
  try {
    const png = await sharp(data, { limitInputPixels: 8192 * 8192 })
      .rotate()
      .resize(width * scale, height * scale, { fit: "cover" })
      .png()
      .toBuffer();
    return { image: await loadImage(png), width, height };
  } catch {
    return null;
  }
}

/** Width the thumbnail takes from the text of the reply block. */
function thumbSpaceOf(thumb: ImageLayout | null): number {
  return thumb && !thumb.sticker ? thumb.width : 0;
}

async function layoutReply(
  ctx: SKRSContext2D,
  reply: QuoteMessage,
  theme: QuoteTheme,
  scale: number,
): Promise<ReplyLayout> {
  const measure = makeMeasure(ctx, M.replySize);
  const name = reply.author.displayName;
  const color = nameColorFor(reply.author.id, theme, reply.author.anonymous);
  const preview =
    stripWhatsAppMarkup(reply.text)
      .replace(/\s*\n\s*/g, " ")
      .trim() || REPLY_LABELS[reply.type];
  const media = reply.attachment;
  const thumb = !media
    ? null
    : media.type === "sticker"
      ? await loadStickerImage(media.data, M.replySticker, scale)
      : await loadReplyPhoto(media.data, scale);
  const thumbSpace = thumbSpaceOf(thumb);
  const innerMax =
    M.contentMaxWidth - M.replyBar - M.replyPadX * 2 - thumbSpace;
  const text = layoutText(
    [{ text: truncateGraphemes(preview, 300), style: PLAIN_STYLE }],
    {
      maxWidth: innerMax,
      maxLines: QUOTE_CONFIG.maxReplyLines,
      measure,
    },
  );

  ctx.font = quoteFont(M.replyNameSize, { bold: true });
  const nameWidth = Math.min(ctx.measureText(name).width, innerMax);
  if (thumb?.sticker) {
    // The picture replaces the "Sticker" label.
    return {
      name,
      color,
      text: { ...text, lines: [], width: 0 },
      thumb,
      width: M.replyBar + M.replyPadX * 2 + Math.max(nameWidth, thumb.width),
      height: M.replyPadY * 2 + M.replyLine + M.replyStickerGap + thumb.height,
    };
  }
  const width =
    M.replyBar + M.replyPadX * 2 + thumbSpace + Math.max(nameWidth, text.width);
  const height = M.replyPadY * 2 + M.replyLine * (1 + text.lines.length);
  return { name, color, text, thumb, width, height };
}

async function computeLayout(
  ctx: SKRSContext2D,
  message: QuoteMessage,
  opts: QuoteRenderOptions,
  theme: QuoteTheme,
  scale: number,
): Promise<BubbleLayout> {
  const name = message.author.displayName;
  const nameColor = nameColorFor(
    message.author.id,
    theme,
    message.author.anonymous,
  );
  const usernameLabel =
    !message.author.anonymous && message.author.username
      ? `@${message.author.username}`
      : null;
  ctx.font = quoteFont(M.nameSize, { bold: true });
  let nameWidth = ctx.measureText(name).width;
  if (usernameLabel) {
    ctx.font = quoteFont(M.usernameSize);
    nameWidth += M.usernameGap + ctx.measureText(usernameLabel).width;
  }
  nameWidth = Math.min(nameWidth, M.contentMaxWidth);

  const reply =
    opts.includeReply && message.quotedMessage && QUOTE_CONFIG.maxQuoteDepth > 0
      ? await layoutReply(ctx, message.quotedMessage, theme, scale)
      : null;

  const image =
    message.attachment?.type === "image"
      ? await loadAttachment(message.attachment.data, scale)
      : message.attachment?.type === "sticker"
        ? await loadStickerImage(message.attachment.data, M.stickerSize, scale)
        : null;

  const rawText = truncateGraphemes(
    message.text.trim(),
    QUOTE_CONFIG.maxTextLength,
  );
  const text = rawText
    ? layoutText(formatWhatsAppText(rawText, message.mentions), {
        maxWidth: M.contentMaxWidth,
        maxLines: QUOTE_CONFIG.maxLines,
        measure: makeMeasure(ctx, M.textSize),
      })
    : null;

  const time = formatQuoteTime(message.timestamp);
  ctx.font = quoteFont(M.timeSize);
  const timeWidth = time ? ctx.measureText(time).width : 0;

  const timeOnImage = Boolean(time && image && !image.sticker && !text);
  const lastLineWidth = text?.lines.at(-1)?.width ?? 0;
  const timeInline = Boolean(
    time && text && lastLineWidth + M.timeGap + timeWidth <= M.contentMaxWidth,
  );

  let contentWidth = Math.max(nameWidth, reply?.width ?? 0, text?.width ?? 0);
  if (time && !timeOnImage) {
    contentWidth = Math.max(
      contentWidth,
      timeInline ? lastLineWidth + M.timeGap + timeWidth : timeWidth,
    );
  }
  let width = Math.max(M.minBubbleWidth, contentWidth + M.padX * 2);
  if (image) {
    const inset = image.sticker ? M.padX : M.imageInset;
    width = Math.max(width, image.width + inset * 2);
  }

  let height = M.padTop + M.nameLine;
  if (reply) height += reply.height + M.replyGap;
  if (image) {
    height +=
      image.height +
      (text || image.sticker ? M.imageGap : M.imageInset - M.padBottom);
  }
  if (text) height += text.lines.length * M.textLine;
  if (time && !timeInline && !timeOnImage) height += M.timeLine;
  height += M.padBottom;

  return {
    name,
    nameColor,
    nameWidth,
    usernameLabel,
    reply,
    image,
    text,
    time,
    timeWidth,
    timeInline,
    timeOnImage,
    width,
    height: Math.min(height, QUOTE_CONFIG.maxCanvasHeight),
  };
}

function bubblePath(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const r = M.radius;
  ctx.beginPath();
  // Top-left corner is square: the tail attaches there.
  ctx.moveTo(x, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y);
  ctx.closePath();
}

function tailPath(ctx: SKRSContext2D, x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x + 1, y);
  ctx.lineTo(x - M.tail + 2, y);
  ctx.quadraticCurveTo(x - M.tail - 0.5, y, x - M.tail + 1, y + 2.2);
  ctx.lineTo(x, y + 12.5);
  ctx.lineTo(x + 1, y + 12.5);
  ctx.closePath();
}

function roundRectPath(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawDefaultAvatar(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  theme: QuoteTheme,
) {
  const d = M.avatar;
  const cx = x + d / 2;
  const cy = y + d / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
  ctx.fillStyle = theme.avatarBackground;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = theme.avatarForeground;
  // Head
  ctx.beginPath();
  ctx.arc(cx, y + d * 0.39, d * 0.19, 0, Math.PI * 2);
  ctx.fill();
  // Shoulders
  ctx.beginPath();
  ctx.ellipse(cx, y + d * 0.98, d * 0.36, d * 0.33, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}

function drawAvatar(
  ctx: SKRSContext2D,
  avatar: Image | null,
  x: number,
  y: number,
  theme: QuoteTheme,
) {
  if (!avatar) {
    drawDefaultAvatar(ctx, x, y, theme);
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + M.avatar / 2, y + M.avatar / 2, M.avatar / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(avatar, x, y, M.avatar, M.avatar);
  ctx.restore();
}

function ellipsizeName(
  ctx: SKRSContext2D,
  name: string,
  maxWidth: number,
): string {
  if (ctx.measureText(name).width <= maxWidth) return name;
  const graphemes = [
    ...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name),
  ].map((s) => s.segment);
  while (
    graphemes.length > 1 &&
    ctx.measureText(`${graphemes.join("")}…`).width > maxWidth
  ) {
    graphemes.pop();
  }
  return `${graphemes.join("").trimEnd()}…`;
}

function baseline(top: number, lineHeight: number, size: number): number {
  return top + (lineHeight + size * 0.72) / 2;
}

function drawTextLayout(
  ctx: SKRSContext2D,
  layout: TextLayout,
  x: number,
  top: number,
  opts: { size: number; lineHeight: number; color: string; linkColor: string },
) {
  layout.lines.forEach((line, index) => {
    const y = baseline(
      top + index * opts.lineHeight,
      opts.lineHeight,
      opts.size,
    );
    let cursor = x;
    for (const piece of line.pieces) {
      ctx.font = textFont(piece.style, opts.size);
      ctx.fillStyle = piece.style.kind === "text" ? opts.color : opts.linkColor;
      const text = emojiText(ctx, piece.text, piece.style);
      ctx.font = textFont(piece.style, opts.size);
      ctx.fillText(text, cursor, y);
      if (piece.style.strike) {
        const strikeY = y - opts.size * 0.3;
        ctx.fillRect(cursor, strikeY, piece.width, Math.max(1, opts.size / 14));
      }
      cursor += piece.width;
    }
  });
}

function drawReply(
  ctx: SKRSContext2D,
  reply: ReplyLayout,
  x: number,
  y: number,
  width: number,
  theme: QuoteTheme,
) {
  ctx.save();
  roundRectPath(ctx, x, y, width, reply.height, M.replyRadius);
  ctx.fillStyle = theme.replyBackground;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = reply.color;
  ctx.fillRect(x, y, M.replyBar, reply.height);
  if (reply.thumb && !reply.thumb.sticker) {
    // Taller than short blocks: the clip above trims it evenly.
    const { image, width: w, height: h } = reply.thumb;
    ctx.drawImage(image, x + width - w, y + (reply.height - h) / 2, w, h);
  }
  ctx.restore();

  const innerX = x + M.replyBar + M.replyPadX;
  const innerMax =
    width - M.replyBar - M.replyPadX * 2 - thumbSpaceOf(reply.thumb);
  if (reply.thumb?.sticker) {
    const { image, width: w, height: h } = reply.thumb;
    ctx.drawImage(
      image,
      innerX,
      y + M.replyPadY + M.replyLine + M.replyStickerGap,
      w,
      h,
    );
  }
  ctx.font = quoteFont(M.replyNameSize, { bold: true });
  ctx.fillStyle = reply.color;
  ctx.fillText(
    ellipsizeName(ctx, reply.name, innerMax),
    innerX,
    baseline(y + M.replyPadY, M.replyLine, M.replyNameSize),
  );
  drawTextLayout(ctx, reply.text, innerX, y + M.replyPadY + M.replyLine, {
    size: M.replySize,
    lineHeight: M.replyLine,
    color: theme.replyText,
    linkColor: theme.replyText,
  });
}

function drawTimeOnImage(
  ctx: SKRSContext2D,
  time: string,
  timeWidth: number,
  imgX: number,
  imgY: number,
  img: ImageLayout,
) {
  const gradientTop = imgY + img.height - 28;
  const gradient = ctx.createLinearGradient(
    0,
    gradientTop,
    0,
    imgY + img.height,
  );
  gradient.addColorStop(0, "rgba(11,20,26,0)");
  gradient.addColorStop(1, "rgba(11,20,26,0.5)");
  ctx.save();
  roundRectPath(ctx, imgX, imgY, img.width, img.height, M.imageRadius);
  ctx.clip();
  ctx.fillStyle = gradient;
  ctx.fillRect(imgX, gradientTop, img.width, 28);
  ctx.restore();
  ctx.font = quoteFont(M.timeSize);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillText(time, imgX + img.width - timeWidth - 7, imgY + img.height - 6);
}

/**
 * Renders the quote as a transparent PNG (logical size × renderScale).
 * Pure function of its input: no network, no WhatsApp.
 */
export async function renderQuotePng(
  message: QuoteMessage,
  opts: QuoteRenderOptions,
): Promise<Buffer> {
  ensureQuoteFonts();
  const theme = getQuoteTheme(opts.theme);
  const scale = QUOTE_CONFIG.renderScale;

  // A scratch context only for measuring.
  const measureCtx = createCanvas(1, 1).getContext("2d");
  const layout = await computeLayout(measureCtx, message, opts, theme, scale);
  const avatar = message.author.anonymous
    ? null
    : await loadAvatar(message.author.avatar, Math.round(M.avatar * scale));

  const bubbleX = M.margin + M.avatar + M.avatarGap + M.tail;
  const bubbleY = M.margin;
  const width = Math.ceil(bubbleX + layout.width + M.margin);
  const height = Math.ceil(
    M.margin + Math.max(layout.height, M.avatar) + M.margin,
  );

  const canvas = createCanvas(
    Math.ceil(width * scale),
    Math.ceil(height * scale),
  );
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.textBaseline = "alphabetic";
  ctx.clearRect(0, 0, width, height);

  drawAvatar(ctx, avatar, M.margin, bubbleY, theme);

  // Bubble (+ the faint 1px edge WhatsApp uses in light mode).
  ctx.save();
  if (theme.name === "light") {
    ctx.shadowColor = "rgba(11,20,26,0.16)";
    ctx.shadowBlur = 1;
    ctx.shadowOffsetY = 1;
  }
  ctx.fillStyle = theme.bubble;
  bubblePath(ctx, bubbleX, bubbleY, layout.width, layout.height);
  ctx.fill();
  tailPath(ctx, bubbleX, bubbleY);
  ctx.fill();
  ctx.restore();

  ctx.save();
  bubblePath(ctx, bubbleX, bubbleY, layout.width, layout.height);
  ctx.clip();

  const contentX = bubbleX + M.padX;
  const contentWidth = layout.width - M.padX * 2;
  let y = bubbleY + M.padTop;

  // Name (author colour) + optional "@username" in grey, like WhatsApp does
  // for people who are not in your contacts. Both shrink with "…" if needed.
  let usernameText: string | null = null;
  let usernameWidth = 0;
  if (layout.usernameLabel) {
    ctx.font = quoteFont(M.usernameSize);
    usernameText = ellipsizeName(ctx, layout.usernameLabel, contentWidth * 0.5);
    usernameWidth = ctx.measureText(usernameText).width;
  }
  const nameMax = usernameText
    ? contentWidth - M.usernameGap - usernameWidth
    : contentWidth;
  ctx.font = quoteFont(M.nameSize, { bold: true });
  ctx.fillStyle = layout.nameColor;
  const nameText = ellipsizeName(ctx, layout.name, nameMax);
  const nameBaseline = baseline(y, M.nameLine, M.nameSize);
  ctx.fillText(nameText, contentX, nameBaseline);
  if (usernameText) {
    const nameDrawn = ctx.measureText(nameText).width;
    ctx.font = quoteFont(M.usernameSize);
    ctx.fillStyle = theme.timestamp;
    ctx.fillText(
      usernameText,
      contentX + nameDrawn + M.usernameGap,
      nameBaseline,
    );
  }
  y += M.nameLine;

  if (layout.reply) {
    drawReply(ctx, layout.reply, contentX, y, contentWidth, theme);
    y += layout.reply.height + M.replyGap;
  }

  if (layout.image?.sticker) {
    const { image, width: w, height: h } = layout.image;
    ctx.drawImage(image, contentX, y, w, h);
    y += h + M.imageGap;
  } else if (layout.image) {
    const imgX = bubbleX + M.imageInset;
    const img = layout.image;
    const imgW = layout.width - M.imageInset * 2;
    ctx.save();
    roundRectPath(ctx, imgX, y, imgW, img.height, M.imageRadius);
    ctx.clip();
    ctx.drawImage(
      img.image,
      imgX + (imgW - img.width) / 2,
      y,
      img.width,
      img.height,
    );
    ctx.restore();
    if (layout.timeOnImage && layout.time) {
      drawTimeOnImage(ctx, layout.time, layout.timeWidth, imgX, y, {
        ...img,
        width: imgW,
      });
    }
    y += img.height + (layout.text ? M.imageGap : 0);
  }

  if (layout.text) {
    drawTextLayout(ctx, layout.text, contentX, y, {
      size: M.textSize,
      lineHeight: M.textLine,
      color: theme.text,
      linkColor: theme.link,
    });
    y += layout.text.lines.length * M.textLine;
  }

  if (layout.time && !layout.timeOnImage) {
    ctx.font = quoteFont(M.timeSize);
    ctx.fillStyle = theme.timestamp;
    const timeX = bubbleX + layout.width - M.padX - layout.timeWidth;
    const rowTop = layout.timeInline ? y - M.textLine : y;
    const rowHeight = layout.timeInline ? M.textLine : M.timeLine;
    ctx.fillText(layout.time, timeX, rowTop + rowHeight + 1);
  }

  ctx.restore();
  return canvas.encode("png");
}
