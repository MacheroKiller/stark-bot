import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import sharp from "sharp";
import type { CoinSide } from "./coin";
import {
  buildCoinflipSvg,
  COINFLIP_SVG_HEIGHT,
  COINFLIP_SVG_WIDTH,
  type CoinflipFramePose,
} from "./coinflip.svg";

const FRAME_COUNT = 24;
const EXTRA_FLIPS = 4;
/** ~70ms per frame → ~14 fps */
const FPS = 14;
/** Hold the landed face on screen (~570ms). */
const HOLD_FRAMES = 8;

/** Resting Y near the bottom of the canvas. */
const LAND_Y = COINFLIP_SVG_HEIGHT - 110;
/** Peak of the toss. */
const PEAK_Y = 78;

/** Ease-out cubic: fast start, slow finish. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

/** Ease-in-out for the vertical toss arc. */
export function easeInOutQuad(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
}

/**
 * Total tumble degrees so the animation ends showing `result`
 * (0° = head face-on; 180° = tail face-on).
 */
export function landingFlipDegrees(result: CoinSide): number {
  return EXTRA_FLIPS * 360 + (result === "tail" ? 180 : 0);
}

/**
 * Pose for animation frame `frameIndex` (0..frameCount-1)
 * ending with the winning face at rest.
 */
export function spinFramePose(
  result: CoinSide,
  frameIndex: number,
  frameCount = FRAME_COUNT,
): CoinflipFramePose {
  const end = landingFlipDegrees(result);
  const t = frameCount <= 1 ? 1 : frameIndex / (frameCount - 1);
  const flipAngleDeg = end * easeOutCubic(t);

  // Toss up then down: parabola peaking at mid-flight.
  const arc = Math.sin(Math.PI * easeInOutQuad(t));
  const centerY = LAND_Y - (LAND_Y - PEAK_Y) * arc;

  return { flipAngleDeg, centerY };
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
 * Builds an H.264 MP4 of the coin toss landing on `result`.
 * WhatsApp “GIFs” are MP4 + gifPlayback — raw .gif buffers do not play.
 */
export async function encodeCoinflipGif(result: CoinSide): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "coinflip-spin-"));
  try {
    let frameNo = 0;
    for (let i = 0; i < FRAME_COUNT; i++) {
      const pose = spinFramePose(result, i);
      const png = await sharp(Buffer.from(buildCoinflipSvg(pose)))
        .resize(COINFLIP_SVG_WIDTH, COINFLIP_SVG_HEIGHT)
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

    // Even dimensions required by yuv420p / libx264.
    const w = COINFLIP_SVG_WIDTH;
    const h = COINFLIP_SVG_HEIGHT;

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
      `scale=${w}:${h}`,
      outPath,
    ]);

    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
