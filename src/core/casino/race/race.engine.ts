import { RACE_CONFIG } from "./race.config";
import type {
  Finish,
  Horse,
  RaceResult,
  RaceSnapshot,
  SimulationRules,
} from "./race.types";

/** Horse names; an entry with an emoji shows it instead of its lane's. */
const NAMES: readonly (string | { name: string; emoji: string })[] = [
  "Relámpago",
  "Tormenta",
  "Fantasma",
  "Centella",
  "Titán",
  "Eclipse",
  "Don Croquetas",
  "Último Samurai",
  "Turbo Arepa",
  "Patas de WiFi",
  "Mate Amargo",
  "Capitán Siesta",
  "Rayo de Barrio",
  "Doña Milanga",
  "El Cometa",
  "Pura Espuma",
  { name: "Ciro", emoji: "🦧" },
];
const STYLES = [
  { color: "#f4b942", emoji: "⚡" },
  { color: "#70c7ff", emoji: "🌊" },
  { color: "#ef779a", emoji: "🌸" },
  { color: "#a4dd67", emoji: "🍀" },
  { color: "#bf9aff", emoji: "🌙" },
  { color: "#ff865f", emoji: "🔥" },
];

function horseIdentity(
  entry: (typeof NAMES)[number],
  style: (typeof STYLES)[number],
): { name: string; color: string; emoji: string } {
  return typeof entry === "string"
    ? { name: entry, ...style }
    : { name: entry.name, color: style.color, emoji: entry.emoji };
}

/** Mulberry32: deterministic for a given 32-bit seed. */
export function raceRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Both the public odds and the actual race use the same physical model.
 * No bets or player information enter this function. */
export function simulateRace(
  horses: readonly Horse[],
  seed: number,
  capture = true,
  rules: SimulationRules = RACE_CONFIG,
): RaceResult {
  const random = raceRandom(seed);
  const { distance, stepSeconds: dt, maxSimulationSeconds } = rules;
  const runners = horses.map((horse) => ({
    horse,
    position: 0,
    speed: 0,
    form: (random() - 0.5) * 5,
    surge: 0,
    finish: false,
  }));
  const finish: Finish[] = [];
  const snapshots: RaceSnapshot[] = [];
  const snapshot = (time: number) => {
    if (!capture) return;
    snapshots.push({
      time,
      positions: runners.map((r) => r.position),
      speeds: runners.map((r) => r.speed),
      finished: finish.map((f) => f.number),
    });
  };
  snapshot(0);
  for (
    let step = 1;
    finish.length < runners.length && step * dt <= maxSimulationSeconds;
    step++
  ) {
    const crossed: Finish[] = [];
    for (const runner of runners) {
      if (runner.finish) continue;
      const { horse, position, speed } = runner;
      const progress = position / distance;
      // Independent form and changing bursts allow lead changes in each section.
      if (step % 6 === 1)
        runner.surge = (random() - 0.5) * (4.5 - horse.consistency * 0.25);
      const fatigue =
        Math.max(0, progress - 0.35) * (5.5 - horse.stamina * 0.48);
      const target =
        13.5 + horse.speed * 0.38 + runner.form + runner.surge - fatigue;
      const acceleration = 2.7 + horse.acceleration * 0.32;
      runner.speed = Math.max(
        0,
        speed +
          Math.max(
            -acceleration * dt,
            Math.min(acceleration * dt, target - speed),
          ),
      );
      const advance = ((speed + runner.speed) * dt) / 2;
      runner.position = Math.min(distance, position + advance);
      if (runner.position === distance) {
        crossed.push({
          number: horse.number,
          time: (step - 1) * dt + (dt * (distance - position)) / advance,
        });
        runner.finish = true;
        runner.speed = 0;
      }
    }
    finish.push(
      ...crossed.sort((a, b) => a.time - b.time || a.number - b.number),
    );
    snapshot(step * dt);
  }
  if (finish.length !== horses.length)
    throw new Error("Race exceeded simulation limit");
  return { distance, snapshots, finish };
}

export function estimateProbabilities(
  horses: readonly Horse[],
  seed: number,
  samples: number,
): number[] {
  const random = raceRandom(seed);
  const wins = horses.map(() => 0);
  for (let i = 0; i < samples; i++) {
    const winner = simulateRace(horses, Math.floor(random() * 2 ** 32), false)
      .finish[0]!;
    wins[horses.findIndex((horse) => horse.number === winner.number)]!++;
  }
  // Laplace smoothing keeps every advertised probability positive.
  return wins.map((count) => (count + 1) / (samples + horses.length));
}

export function createHorses(
  seed: number,
  count: number = RACE_CONFIG.horseCount,
): Horse[] {
  if (!Number.isInteger(count) || count < 4 || count > 6)
    throw new Error("Horse count must be 4–6");
  const random = raceRandom(seed);
  const names = [...NAMES];
  const trait = () => 4 + Math.floor(random() * 5);
  const horses = Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    ...horseIdentity(
      names.splice(Math.floor(random() * names.length), 1)[0]!,
      STYLES[index]!,
    ),
    speed: trait(),
    stamina: trait(),
    acceleration: trait(),
    consistency: trait(),
    probability: 0,
    multiplier: 0,
  }));
  const probabilities = estimateProbabilities(
    horses,
    seed ^ 0xa53c4811,
    RACE_CONFIG.probabilitySamples,
  );
  return horses.map((horse, index) => {
    const probability = probabilities[index]!;
    // Conservative sampling allowance limits the expected virtual return.
    const upper =
      probability +
      2 *
        Math.sqrt(
          (probability * (1 - probability)) / RACE_CONFIG.probabilitySamples,
        );
    const multiplier =
      Math.floor(
        Math.min(
          RACE_CONFIG.maxMultiplier,
          Math.max(RACE_CONFIG.minMultiplier, RACE_CONFIG.targetReturn / upper),
        ) * 10,
      ) / 10;
    return { ...horse, probability, multiplier };
  });
}

export function racePayout(amount: number, horse: Horse): number {
  return Math.floor((amount * Math.round(horse.multiplier * 10)) / 10);
}
