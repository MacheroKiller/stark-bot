import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import sharp from "sharp";
import { buildRouletteSvg, ROULETTE_SVG_SIZE } from "./roulette.svg";
import { landingRotationDegrees } from "./wheel";

const FRAME_COUNT = 28;
const EXTRA_TURNS = 5;
/** ~70ms per frame → ~14 fps */
const FPS = 14;
/** Hold the final pocket on screen (~600ms). */
const HOLD_FRAMES = 9;

/** Ease-out cubic: fast start, slow finish. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

/**
 * Absolute wheel rotation (degrees) for animation frame `frameIndex` (0..frameCount-1)
 * ending with the winning pocket under the pointer.
 */
export function spinFrameRotation(
  winningNumber: number,
  frameIndex: number,
  frameCount = FRAME_COUNT,
  extraTurns = EXTRA_TURNS,
): number {
  const end = landingRotationDegrees(winningNumber) + extraTurns * 360;
  const from = end - extraTurns * 360;
  const t = frameCount <= 1 ? 1 : frameIndex / (frameCount - 1);
  return from + (end - from) * easeOutCubic(t);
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

/**
 * Builds an H.264 MP4 of the spin landing on `winningNumber`.
 * WhatsApp “GIFs” are MP4 + gifPlayback — raw .gif buffers do not play.
 */
export async function encodeRouletteGif(
  winningNumber: number,
): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "roulette-spin-"));
  try {
    let frameNo = 0;
    for (let i = 0; i < FRAME_COUNT; i++) {
      const rotation = spinFrameRotation(winningNumber, i);
      const png = await sharp(Buffer.from(buildRouletteSvg(rotation)))
        .resize(ROULETTE_SVG_SIZE, ROULETTE_SVG_SIZE)
        .png()
        .toBuffer();
      await writeFile(
        join(dir, `frame-${String(frameNo).padStart(3, "0")}.png`),
        png,
      );
      frameNo += 1;
    }

    const lastPath = join(
      dir,
      `frame-${String(frameNo - 1).padStart(3, "0")}.png`,
    );
    const lastPng = await readFile(lastPath);
    for (let h = 0; h < HOLD_FRAMES; h++) {
      await writeFile(
        join(dir, `frame-${String(frameNo).padStart(3, "0")}.png`),
        lastPng,
      );
      frameNo += 1;
    }

    const outPath = join(dir, "spin.mp4");
    await runFfmpeg([
      "-y",
      "-framerate",
      String(FPS),
      "-i",
      join(dir, "frame-%03d.png"),
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "-vf",
      `scale=${ROULETTE_SVG_SIZE}:${ROULETTE_SVG_SIZE}`,
      outPath,
    ]);

    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
