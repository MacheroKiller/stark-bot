import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHorses, simulateRace } from "../core/casino/race/race.engine";
import { renderRaceMedia } from "../core/casino/race/race.media";
import { renderRaceFrame } from "../core/casino/race/race.render";

const directory = process.argv[2] ?? "artifacts/race-preview";
const horses = createHorses(42);
const result = simulateRace(horses, 123);
const last = result.snapshots.at(-1)!.time;
await mkdir(directory, { recursive: true });
await Promise.all([
  writeFile(join(directory, "start.png"), renderRaceFrame(horses, result, 0)),
  writeFile(
    join(directory, "midrace.png"),
    renderRaceFrame(horses, result, last * 0.5),
  ),
  writeFile(
    join(directory, "finish.png"),
    renderRaceFrame(horses, result, last),
  ),
  writeFile(
    join(directory, "podium.png"),
    renderRaceFrame(horses, result, last, true),
  ),
  writeFile(
    join(directory, "result.json"),
    JSON.stringify({ horses, result }, null, 2),
  ),
]);
await writeFile(
  join(directory, "race.mp4"),
  await renderRaceMedia(horses, result),
);
console.log(`Race preview saved to ${directory}`);
