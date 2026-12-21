import { spawn } from "child_process";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import ffmpegPath from "ffmpeg-static";
import sharp from "sharp";

/** WhatsApp sticker canvas max edge (px). */
const STICKER_MAX_EDGE = 512;
/** Reject downloads larger than this before converting. */
export const STICKER_MAX_BYTES = 8 * 1024 * 1024;
/**
 * Videos are clipped to {@link STICKER_VIDEO_MAX_SECONDS}, so the source file
 * may be larger than a static sticker payload.
 */
export const STICKER_VIDEO_INPUT_MAX_BYTES = 40 * 1024 * 1024;
/** Target animated sticker size (WhatsApp plays best under ~1 MB). */
const ANIMATED_WEBP_MAX_BYTES = 900 * 1024;
/** Sound sticker limits from Baileys / WA Web. */
export const STICKER_SOUND_MAX_BYTES = 1024 * 1024;
export const STICKER_VIDEO_MAX_SECONDS = 10;

export type SoundStickerParts = {
  sticker: Buffer;
  sound?: Buffer;
  isAnimated: boolean;
};

/**
 * Converts an image buffer into a static WhatsApp sticker (WebP ≤ 512×512).
 */
export async function imageToStickerWebp(input: Buffer): Promise<Buffer> {
  if (!input?.length) {
    throw new Error("Empty image buffer");
  }
  if (input.length > STICKER_MAX_BYTES) {
    throw new Error(`Image too large (${input.length} bytes)`);
  }

  return sharp(input)
    .rotate() // honor EXIF orientation
    .resize(STICKER_MAX_EDGE, STICKER_MAX_EDGE, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 90 })
    .toBuffer();
}

function runFfmpeg(args: string[]): Promise<void> {
  const bin = ffmpegPath;
  if (typeof bin !== "string") {
    throw new Error("ffmpeg-static binary not found");
  }

  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      stdio: ["ignore", "ignore", "pipe"] as const,
    });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code: number | null) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-800)}`));
    });
  });
}

async function encodeAnimatedWebp(
  inputPath: string,
  outputPath: string,
  opts: { fps: number; quality: number; seconds: number },
): Promise<Buffer> {
  // Scale to fit within 512×512; keep original aspect ratio (no black pad).
  const vf = [
    `scale=${STICKER_MAX_EDGE}:${STICKER_MAX_EDGE}:force_original_aspect_ratio=decrease`,
    `fps=${opts.fps}`,
  ].join(",");

  await runFfmpeg([
    "-y",
    "-i",
    inputPath,
    "-t",
    String(opts.seconds),
    "-an",
    "-vf",
    vf,
    "-loop",
    "0",
    "-c:v",
    "libwebp",
    "-quality",
    String(opts.quality),
    "-compression_level",
    "6",
    outputPath,
  ]);

  return readFile(outputPath);
}

async function encodeStickerSound(
  inputPath: string,
  outputPath: string,
  seconds: number,
): Promise<Buffer | undefined> {
  try {
    await runFfmpeg([
      "-y",
      "-i",
      inputPath,
      "-t",
      String(seconds),
      "-vn",
      "-c:a",
      "libopus",
      "-b:a",
      "48k",
      "-ac",
      "1",
      outputPath,
    ]);
  } catch {
    // No audio track / encode failure → silent animated sticker.
    return undefined;
  }

  const sound = await readFile(outputPath);
  if (!sound.length || sound.length > STICKER_SOUND_MAX_BYTES) {
    return undefined;
  }
  // OggS magic — Baileys rejects non-Ogg/Opus sound.
  if (sound.subarray(0, 4).toString("latin1") !== "OggS") {
    return undefined;
  }
  return sound;
}

/**
 * Converts a video into an animated WebP sticker + optional Ogg Opus sound.
 * Clips to {@link STICKER_VIDEO_MAX_SECONDS}.
 */
export async function videoToSoundSticker(
  input: Buffer,
): Promise<SoundStickerParts> {
  if (!input?.length) {
    throw new Error("Empty video buffer");
  }
  if (input.length > STICKER_VIDEO_INPUT_MAX_BYTES) {
    throw new Error(`Video too large (${input.length} bytes)`);
  }

  const dir = await mkdtemp(join(tmpdir(), "stark-sticker-"));
  const inputPath = join(dir, "input.bin");
  const webpPath = join(dir, "sticker.webp");
  const oggPath = join(dir, "sound.ogg");

  try {
    await writeFile(inputPath, input);

    const attempts = [
      { fps: 15, quality: 55, seconds: STICKER_VIDEO_MAX_SECONDS },
      { fps: 12, quality: 40, seconds: STICKER_VIDEO_MAX_SECONDS },
      { fps: 10, quality: 30, seconds: Math.min(8, STICKER_VIDEO_MAX_SECONDS) },
      { fps: 8, quality: 25, seconds: 6 },
    ];

    let sticker: Buffer | null = null;
    let usedSeconds = STICKER_VIDEO_MAX_SECONDS;
    for (const attempt of attempts) {
      const buf = await encodeAnimatedWebp(inputPath, webpPath, attempt);
      usedSeconds = attempt.seconds;
      sticker = buf;
      if (buf.length <= ANIMATED_WEBP_MAX_BYTES) break;
    }

    if (!sticker?.length) {
      throw new Error("Failed to encode animated sticker");
    }

    const sound = await encodeStickerSound(inputPath, oggPath, usedSeconds);

    return {
      sticker,
      sound,
      isAnimated: true,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
