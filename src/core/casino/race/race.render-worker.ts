import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { RACE_CONFIG } from "./race.config";
import { renderRaceFrame } from "./race.render";
import type { Horse, RaceResult } from "./race.types";

const directory = process.argv[2]!;
const { horses, result } = JSON.parse(
  await readFile(join(directory, "race.json"), "utf8"),
) as { horses: Horse[]; result: RaceResult };
const { fps, durationSeconds, podiumSeconds } = RACE_CONFIG.media;
const frames = Math.round(fps * durationSeconds);
const raceFrames = frames - Math.round(fps * podiumSeconds);
const lastTime = result.snapshots.at(-1)!.time;
let podium: Buffer | undefined;
for (let index = 0; index < frames; index++) {
  const isPodium = index >= raceFrames;
  const frame = isPodium
    ? (podium ??= renderRaceFrame(horses, result, lastTime, true))
    : renderRaceFrame(
        horses,
        result,
        (lastTime * index) / (raceFrames - 1),
        false,
        index / fps,
      );
  await writeFile(
    join(directory, `frame-${String(index).padStart(4, "0")}.png`),
    frame,
  );
}
