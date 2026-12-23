import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import sharp from "sharp";
import type { Card } from "./cards";
import {
  BLACKJACK_SVG_HEIGHT,
  BLACKJACK_SVG_WIDTH,
  buildBlackjackSvg,
} from "./blackjack.svg";

const FPS = 14;
const HOLD_FRAMES = 10;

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

async function encodeFrames(svgs: string[]): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "blackjack-table-"));
  try {
    let frameNo = 0;
    for (const svg of svgs) {
      const png = await sharp(Buffer.from(svg))
        .resize(BLACKJACK_SVG_WIDTH, BLACKJACK_SVG_HEIGHT)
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

    const outPath = join(dir, "table.mp4");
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
      `scale=${BLACKJACK_SVG_WIDTH}:${BLACKJACK_SVG_HEIGHT}`,
      outPath,
    ]);

    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Dealer opening: one card face down and one face up. */
export async function encodeBlackjackOpeningGif(
  dealerCards: readonly Card[],
): Promise<Buffer> {
  const frames = [
    buildBlackjackSvg({
      cards: dealerCards.slice(0, 1),
      hideHole: true,
      title: "Mesa",
    }),
    buildBlackjackSvg({
      cards: dealerCards.slice(0, 2),
      hideHole: true,
      title: "Mesa",
    }),
  ];
  return encodeFrames(frames);
}

/** Dealer final cards, all face up. */
export async function encodeBlackjackFinalGif(
  dealerCards: readonly Card[],
): Promise<Buffer> {
  const frames = dealerCards.map((_, index) =>
    buildBlackjackSvg({
      cards: dealerCards.slice(0, index + 1),
      hideHole: false,
      title: "Mesa final",
    }),
  );
  return encodeFrames(
    frames.length > 0
      ? frames
      : [
          buildBlackjackSvg({
            cards: [],
            hideHole: false,
            title: "Mesa final",
          }),
        ],
  );
}
