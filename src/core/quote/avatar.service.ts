import sharp from "sharp";
import { TtlCache } from "../../shared/utils/cache/ttl-cache";
import logger from "../../shared/utils/logger/logger";
import { QUOTE_CONFIG } from "./quote.config";

/**
 * Profile pictures for quotes.
 *
 * - The URL comes from WhatsApp (`profilePictureUrl`), never from user text,
 *   and is only fetched if it is HTTPS on a WhatsApp CDN host (no SSRF).
 * - Redirects are refused, the download has a timeout and a byte cap, and
 *   the bytes must decode as an image.
 * - Results, including "no picture", are cached in memory (TTL + max size).
 * - Every failure resolves to `undefined`: a missing avatar never blocks a
 *   quote, the renderer draws the default one.
 */

export type ProfilePictureUrlFn = (
  jid: string,
) => Promise<string | null | undefined>;
export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

const ALLOWED_HOST_SUFFIXES = [".whatsapp.net", ".whatsapp.com", ".fbcdn.net"];

export function isAllowedAvatarUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return ALLOWED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

async function readCapped(
  response: Response,
  maxBytes: number,
): Promise<Buffer> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new Error("Avatar too large");
  if (!response.body) return Buffer.from(await response.arrayBuffer());

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new Error("Avatar too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export class AvatarService {
  private readonly cache = new TtlCache<string, Buffer | null>({
    ttlMs: QUOTE_CONFIG.avatarCacheTtlMs,
    maxEntries: QUOTE_CONFIG.avatarCacheMaxEntries,
  });
  /** Concurrent requests for the same JID share one download. */
  private readonly inFlight = new Map<string, Promise<Buffer | undefined>>();

  constructor(
    private readonly getUrl: ProfilePictureUrlFn,
    private readonly fetchImpl: FetchFn = fetch,
  ) {}

  async getAvatar(jid: string): Promise<Buffer | undefined> {
    if (this.cache.has(jid)) return this.cache.get(jid) ?? undefined;
    const pending = this.inFlight.get(jid);
    if (pending) return pending;

    const task = this.load(jid).finally(() => this.inFlight.delete(jid));
    this.inFlight.set(jid, task);
    return task;
  }

  private async load(jid: string): Promise<Buffer | undefined> {
    try {
      const url = await withTimeout(
        this.getUrl(jid),
        QUOTE_CONFIG.avatarDownloadTimeoutMs,
      );
      if (!url) {
        this.cache.set(jid, null);
        return undefined;
      }
      if (!isAllowedAvatarUrl(url)) {
        logger.warn("[quote] Ignoring avatar URL outside WhatsApp CDN");
        this.cache.set(jid, null);
        return undefined;
      }

      const response = await this.fetchImpl(url, {
        redirect: "error",
        signal: AbortSignal.timeout(QUOTE_CONFIG.avatarDownloadTimeoutMs),
      });
      if (!response.ok) throw new Error(`Avatar HTTP ${response.status}`);
      const raw = await readCapped(response, QUOTE_CONFIG.avatarMaxBytes);

      // Validate + shrink: the renderer only needs a small square.
      const normalized = await sharp(raw, { limitInputPixels: 4096 * 4096 })
        .rotate()
        .resize(192, 192, { fit: "cover" })
        .png()
        .toBuffer();
      this.cache.set(jid, normalized);
      return normalized;
    } catch (error) {
      // Private picture (401/404 from WhatsApp), expired URL, timeout, bad
      // bytes… all mean "use the default avatar". Cache briefly.
      logger.debug("[quote] Avatar unavailable", {
        reason: error instanceof Error ? error.message : String(error),
      });
      this.cache.set(jid, null, 60_000);
      return undefined;
    }
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Timed out")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
