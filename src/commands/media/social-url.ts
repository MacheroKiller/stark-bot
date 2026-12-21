import type { proto } from "baileys";

const ALLOWED_ROOT_HOSTS = [
  "instagram.com",
  "instagr.am",
  "facebook.com",
  "fb.com",
  "fb.watch",
  "youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "tiktok.com",
] as const;

const COOKIE_RETRY_ROOT_HOSTS = [
  "instagram.com",
  "instagr.am",
  "facebook.com",
  "fb.com",
  "fb.watch",
] as const;

function hostMatches(hostname: string, roots: readonly string[]): boolean {
  const host = hostname.toLowerCase();
  return roots.some((root) => host === root || host.endsWith(`.${root}`));
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/gi;

function unwrapQuoted(message: proto.IMessage): proto.IMessage {
  let current = message;
  for (let i = 0; i < 4; i++) {
    const inner =
      current.ephemeralMessage?.message ??
      current.documentWithCaptionMessage?.message ??
      current.editedMessage?.message;
    if (!inner) break;
    current = inner;
  }
  return current;
}

/** Plain text of a quoted WhatsApp message (link previews included). */
export function quotedMessageText(
  message: proto.IMessage | null | undefined,
): string {
  if (!message) return "";
  const m = unwrapQuoted(message);
  const ext = m.extendedTextMessage as
    | (proto.Message.IExtendedTextMessage & { canonicalUrl?: string | null })
    | null
    | undefined;
  return [
    m.conversation,
    ext?.text,
    ext?.matchedText,
    ext?.canonicalUrl,
    m.imageMessage?.caption,
    m.videoMessage?.caption,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n");
}

function stripTrailingPunctuation(raw: string): string {
  return raw.replace(/[),.;!?]+$/g, "");
}

export function isAllowedSocialHost(hostname: string): boolean {
  return hostMatches(hostname, ALLOWED_ROOT_HOSTS);
}

/** Instagram/Facebook often need cookies; YouTube/TikTok usually do not. */
export function socialUrlMayNeedCookies(url: string): boolean {
  try {
    return hostMatches(new URL(url).hostname, COOKIE_RETRY_ROOT_HOSTS);
  } catch {
    return false;
  }
}

/**
 * HTTPS Instagram/Facebook/YouTube/TikTok URL with no credentials and default port.
 * Other hosts are rejected so /sticker never fetches arbitrary links.
 */
export function parseAllowedSocialUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(stripTrailingPunctuation(raw.trim()));
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  if (!isAllowedSocialHost(url.hostname)) return null;
  return url;
}

/** First allowlisted social URL in `text`, if any. */
export function firstAllowedSocialUrl(text: string): URL | null {
  const matches = text.match(URL_IN_TEXT) ?? [];
  for (const match of matches) {
    const parsed = parseAllowedSocialUrl(match);
    if (parsed) return parsed;
  }
  return null;
}

export function socialUrlFromQuotedMessage(
  message: proto.IMessage | null | undefined,
): URL | null {
  return firstAllowedSocialUrl(quotedMessageText(message));
}
