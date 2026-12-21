import { Semaphore } from "../../../shared/utils/concurrency/semaphore";
import { RACE_CONFIG } from "./race.config";
import type { Horse } from "./race.types";

const workers = new Semaphore(RACE_CONFIG.oddsWorkers, RACE_CONFIG.oddsQueue);

export function generateRaceHorses(seed: number): Promise<Horse[]> {
  return workers.run(
    () =>
      new Promise((resolve, reject) => {
        const worker = new Worker(
          new URL("./race.odds-worker.ts", import.meta.url),
        );
        const timer = setTimeout(
          () => finish(new Error("Race odds generation timed out")),
          RACE_CONFIG.oddsTimeoutMs,
        );
        function finish(error?: Error, horses?: Horse[]) {
          clearTimeout(timer);
          worker.terminate();
          if (error) reject(error);
          else resolve(horses!);
        }
        worker.onmessage = (event: MessageEvent<Horse[]>) =>
          finish(undefined, event.data);
        worker.onerror = () => finish(new Error("Race odds generation failed"));
        worker.postMessage(seed);
      }),
  );
}
