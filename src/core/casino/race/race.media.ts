import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { Semaphore } from "../../../shared/utils/concurrency/semaphore";
import { RACE_CONFIG } from "./race.config";
import type { Horse, RaceResult } from "./race.types";

const settings = RACE_CONFIG.media;
const renders = new Semaphore(settings.maxConcurrent, settings.maxQueued);

const TEMP_PREFIX = "stark-horse-race-";
let lastSweep = 0;

/** A killed process cannot run its finally block. Remove only our old render directories. */
export async function pruneRaceMedia(): Promise<void> {
  const now = Date.now();
  if (now - lastSweep < settings.tempRetentionMs) return;
  lastSweep = now;
  const directory = tmpdir();
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith(TEMP_PREFIX)) continue;
    const path = join(directory, entry.name);
    try {
      const info = await stat(path);
      if (process.getuid && info.uid !== process.getuid()) continue;
      if (now - info.mtimeMs >= settings.tempRetentionMs)
        await rm(path, { recursive: true, force: true });
    } catch {
      /* another process may have cleaned this directory */
    }
  }
}

function run(bin: string, args: string[], timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (timeout <= 0) {
      reject(new Error("Race render timed out"));
      return;
    }
    const child = spawn(bin, args, { stdio: "ignore" });
    const timer = setTimeout(() => child.kill("SIGKILL"), timeout);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error("Race renderer or encoder failed"));
    });
  });
}

export function renderRaceMedia(
  horses: readonly Horse[],
  result: RaceResult,
): Promise<Buffer> {
  return renders.run(async () => {
    if (
      settings.width % 2 ||
      settings.height % 2 ||
      settings.fps <= 0 ||
      settings.durationSeconds <= settings.podiumSeconds ||
      settings.width < 2 ||
      settings.height < 2
    )
      throw new Error("Invalid race video settings");
    await pruneRaceMedia().catch(() => {});
    const directory = await mkdtemp(join(tmpdir(), TEMP_PREFIX));
    const deadline = Date.now() + settings.timeoutMs;
    try {
      await writeFile(
        join(directory, "race.json"),
        JSON.stringify({ horses, result }),
      );
      await run(
        process.execPath,
        [join(import.meta.dir, "race.render-worker.ts"), directory],
        deadline - Date.now(),
      );
      const output = join(directory, "race.mp4");
      await run(
        typeof ffmpegPath === "string" && existsSync(ffmpegPath)
          ? ffmpegPath
          : "ffmpeg",
        [
          "-y",
          "-framerate",
          String(settings.fps),
          "-i",
          join(directory, "frame-%04d.png"),
          "-an",
          "-c:v",
          "libx264",
          "-threads",
          "2",
          "-crf",
          String(settings.crf),
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          output,
        ],
        deadline - Date.now(),
      );
      if ((await stat(output)).size > settings.maxBytes)
        throw new Error("Race video exceeds size limit");
      return await readFile(output);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
}
