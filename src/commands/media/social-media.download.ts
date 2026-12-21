import { spawn } from "child_process";
import { existsSync } from "fs";
import { mkdtemp, readdir, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { extname, join, resolve } from "path";
import ffmpegPath from "ffmpeg-static";
import {
  STICKER_MAX_BYTES,
  STICKER_VIDEO_INPUT_MAX_BYTES,
  STICKER_VIDEO_MAX_SECONDS,
} from "./sticker.convert";
import { socialUrlMayNeedCookies } from "./social-url";

export const SOCIAL_DOWNLOAD_TIMEOUT_MS = 45_000;
/** yt-dlp `--max-filesize`; videos are clipped later, images stay smaller. */
export const SOCIAL_DOWNLOAD_MAX_FILESIZE = "40M";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mkv", ".mov", ".m4v"]);
const SKIP_EXTS = new Set([
  ".part",
  ".ytdl",
  ".json",
  ".description",
  ".vtt",
  ".srt",
]);

export type SocialMediaKind = "image" | "video";

export type DownloadedSocialMedia = {
  buffer: Buffer;
  kind: SocialMediaKind;
};

export type SocialDownloadErrorCode =
  | "missing-binary"
  | "failed"
  | "too-large"
  | "unsupported";

export class SocialDownloadError extends Error {
  constructor(
    message: string,
    readonly code: SocialDownloadErrorCode,
  ) {
    super(message);
    this.name = "SocialDownloadError";
  }
}

export type YtDlpRunResult = {
  code: number | null;
  stderr: string;
};

export type SocialDownloadDeps = {
  resolveBinary: () => string;
  runYtDlp: (
    binary: string,
    args: string[],
    timeoutMs: number,
  ) => Promise<YtDlpRunResult>;
};

export function resolveYtDlpBinary(): string {
  const fromEnv = process.env.YT_DLP_PATH?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : "yt-dlp";
}

const DEFAULT_COOKIES_FILE = resolve("auth", "yt-dlp-cookies.txt");
const BROWSER_COOKIE_FALLBACKS = ["edge", "chrome", "brave", "firefox"];

/** Cookie sources for Instagram/Facebook, which often refuse anonymous downloads. */
export function cookieArgAttempts(url?: string): string[][] {
  const attempts: string[][] = [];
  const cookieFile =
    process.env.YT_DLP_COOKIES?.trim() ||
    (existsSync(DEFAULT_COOKIES_FILE) ? DEFAULT_COOKIES_FILE : "");
  if (cookieFile) attempts.push(["--cookies", cookieFile]);

  const browser = process.env.YT_DLP_COOKIES_FROM_BROWSER?.trim();
  if (browser) attempts.push(["--cookies-from-browser", browser]);

  if (attempts.length === 0) attempts.push([]);
  if (!url || socialUrlMayNeedCookies(url)) {
    for (const name of BROWSER_COOKIE_FALLBACKS) {
      const flag = ["--cookies-from-browser", name];
      if (!attempts.some((item) => item[1] === name)) attempts.push(flag);
    }
  }
  return attempts;
}

function ffmpegLocationArgs(): string[] {
  return typeof ffmpegPath === "string" && ffmpegPath.length > 0
    ? ["--ffmpeg-location", ffmpegPath]
    : [];
}

export function buildYtDlpArgs(
  url: string,
  outputTemplate: string,
  extra: string[] = [],
  clipSeconds: number | null = STICKER_VIDEO_MAX_SECONDS,
): string[] {
  return [
    "--no-playlist",
    "--playlist-items",
    "1",
    "--no-warnings",
    "--no-progress",
    "--max-filesize",
    SOCIAL_DOWNLOAD_MAX_FILESIZE,
    "--socket-timeout",
    "20",
    // Prefer a ≤720p stream so DASH merges stay small enough to clip.
    "-f",
    "bv*[height<=720]+ba/b[height<=720]/b",
    "--merge-output-format",
    "mp4",
    ...(clipSeconds
      ? ["--download-sections", `*0-${clipSeconds}`]
      : []),
    ...ffmpegLocationArgs(),
    ...extra,
    "-o",
    outputTemplate,
    "--",
    url,
  ];
}

export function classifyDownloadedMedia(
  filename: string,
  buffer: Buffer,
): SocialMediaKind | null {
  const ext = extname(filename).toLowerCase();
  if (SKIP_EXTS.has(ext)) return null;
  if (IMAGE_EXTS.has(ext)) return "image";
  if (VIDEO_EXTS.has(ext)) return "video";
  return sniffMediaKind(buffer);
}

export function sniffMediaKind(buffer: Buffer): SocialMediaKind | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    return "image";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("latin1") === "RIFF" &&
    buffer.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image";
  }
  if (buffer.length >= 6 && buffer.subarray(0, 3).toString("latin1") === "GIF") {
    return "image";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString("latin1") === "ftyp"
  ) {
    return "video";
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "video";
  }
  return null;
}

export function pickDownloadedFilename(names: string[]): string | null {
  const media = names.filter((name) => {
    const ext = extname(name).toLowerCase();
    if (SKIP_EXTS.has(ext)) return false;
    return IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext) || ext === "";
  });
  const video = media.find((name) => VIDEO_EXTS.has(extname(name).toLowerCase()));
  if (video) return video;
  return media[0] ?? null;
}

async function defaultRunYtDlp(
  binary: string,
  args: string[],
  timeoutMs: number,
): Promise<YtDlpRunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > 8_000) stderr = stderr.slice(-8_000);
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new SocialDownloadError("yt-dlp timed out", "failed"));
    }, timeoutMs);
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      if (error.code === "ENOENT") {
        reject(new SocialDownloadError("yt-dlp not found", "missing-binary"));
        return;
      }
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stderr });
    });
  });
}

const defaultDeps: SocialDownloadDeps = {
  resolveBinary: resolveYtDlpBinary,
  runYtDlp: defaultRunYtDlp,
};

async function clearDir(dir: string): Promise<void> {
  for (const name of await readdir(dir)) {
    await rm(join(dir, name), { recursive: true, force: true }).catch(
      () => undefined,
    );
  }
}

async function runYtDlpAttempts(opts: {
  deps: SocialDownloadDeps;
  binary: string;
  url: string;
  outputTemplate: string;
  attempts: string[][];
  clipSeconds: number | null;
}): Promise<YtDlpRunResult | null> {
  let result: YtDlpRunResult | null = null;
  for (const extra of opts.attempts) {
    result = await opts.deps.runYtDlp(
      opts.binary,
      buildYtDlpArgs(opts.url, opts.outputTemplate, extra, opts.clipSeconds),
      SOCIAL_DOWNLOAD_TIMEOUT_MS,
    );
    if (result.code === 0) break;
  }
  return result;
}

/**
 * Downloads a public Instagram/Facebook/YouTube/TikTok post with yt-dlp.
 * Caller must pass a URL already accepted by {@link parseAllowedSocialUrl}.
 */
export async function downloadSocialMedia(
  url: string,
  deps: SocialDownloadDeps = defaultDeps,
): Promise<DownloadedSocialMedia> {
  const dir = await mkdtemp(join(tmpdir(), "stark-social-"));
  try {
    const binary = deps.resolveBinary();
    const outputTemplate = join(dir, "media.%(ext)s");
    const attempts =
      deps === defaultDeps ? cookieArgAttempts(url) : [[] as string[]];
    let result = await runYtDlpAttempts({
      deps,
      binary,
      url,
      outputTemplate,
      attempts,
      clipSeconds: STICKER_VIDEO_MAX_SECONDS,
    });
    let filename =
      result?.code === 0 ? pickDownloadedFilename(await readdir(dir)) : null;
    // Photo posts can fail time-range clipping; retry the full file.
    if (!filename) {
      await clearDir(dir);
      result = await runYtDlpAttempts({
        deps,
        binary,
        url,
        outputTemplate,
        attempts,
        clipSeconds: null,
      });
      filename =
        result?.code === 0 ? pickDownloadedFilename(await readdir(dir)) : null;
    }
    if (!result || result.code !== 0) {
      throw new SocialDownloadError("yt-dlp failed", "failed");
    }
    if (!filename) {
      throw new SocialDownloadError("no media file", "unsupported");
    }

    const buffer = await readFile(join(dir, filename));
    if (!buffer.length) {
      throw new SocialDownloadError("empty media", "failed");
    }
    const kind = classifyDownloadedMedia(filename, buffer);
    if (!kind) {
      throw new SocialDownloadError("unsupported media", "unsupported");
    }
    const maxBytes =
      kind === "video" ? STICKER_VIDEO_INPUT_MAX_BYTES : STICKER_MAX_BYTES;
    if (buffer.length > maxBytes) {
      throw new SocialDownloadError("too large", "too-large");
    }
    return { buffer, kind };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
