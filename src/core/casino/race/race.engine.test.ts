import { describe, expect, test } from "bun:test";
import {
  createHorses,
  estimateProbabilities,
  racePayout,
  simulateRace,
} from "./race.engine";
import { RACE_CONFIG } from "./race.config";
import { sampleRace, renderRaceFrame } from "./race.render";
import { generateRaceHorses } from "./race.odds";
import sharp from "sharp";

const horses = createHorses(42);

describe("horse race engine", () => {
  test("creates distinct, repeatable fields with four to six horses", () => {
    for (const count of [4, 5, 6]) {
      const lineup = createHorses(123, count);
      expect(lineup).toEqual(createHorses(123, count));
      expect(lineup).toHaveLength(count);
      expect(new Set(lineup.map((h) => h.name)).size).toBe(count);
      expect(lineup.reduce((sum, h) => sum + h.probability, 0)).toBeCloseTo(
        1,
        7,
      );
      expect(
        lineup.every(
          (h) =>
            h.probability > 0 &&
            h.probability < 1 &&
            h.multiplier >= RACE_CONFIG.minMultiplier &&
            h.multiplier <= RACE_CONFIG.maxMultiplier,
        ),
      ).toBe(true);
    }
    expect(() => createHorses(1, 3)).toThrow();
  });

  test("replays all runners and orders crossings by interpolated finish time", () => {
    const race = simulateRace(horses, 123);
    expect(race).toEqual(simulateRace(horses, 123));
    expect(race.finish).toHaveLength(horses.length);
    expect(new Set(race.finish.map((f) => f.number)).size).toBe(horses.length);
    expect(race.snapshots[0]!.positions.every((p) => p === 0)).toBe(true);
    expect(
      race.snapshots.at(-1)!.positions.every((p) => p === race.distance),
    ).toBe(true);
    for (let i = 1; i < race.snapshots.length; i++) {
      const prev = race.snapshots[i - 1]!;
      const current = race.snapshots[i]!;
      expect(
        current.positions.every(
          (p, index) => p >= prev.positions[index]! && p <= race.distance,
        ),
      ).toBe(true);
      expect(current.speeds.every((speed) => speed >= 0)).toBe(true);
      expect(current.finished.slice(0, prev.finished.length)).toEqual(
        prev.finished,
      );
    }
    expect(race.finish.map((f) => f.time)).toEqual(
      [...race.finish].map((f) => f.time).sort((a, b) => a - b),
    );
    expect(race.finish.map((f) => f.number)).not.toEqual(
      simulateRace(horses, 124).finish.map((f) => f.number),
    );
  });

  test("large independent simulation samples agree with published odds and stay below break-even", () => {
    // 80,000 independent races, plus the public odds calibration samples.
    for (let field = 1; field <= 8; field++) {
      const lineup = createHorses(field * 517, 4 + (field % 3));
      const probabilities = estimateProbabilities(
        lineup,
        0xff231c00 + field,
        10_000,
      );
      for (const [index, horse] of lineup.entries()) {
        expect(
          Math.abs(horse.probability - probabilities[index]!),
        ).toBeLessThan(0.045);
        expect(probabilities[index]! * horse.multiplier).toBeLessThan(1);
      }
    }
    expect(racePayout(101, { ...horses[0]!, multiplier: 2.3 })).toBe(232);
  });

  test("equal traits have no lane advantage in 18,000 additional races", () => {
    const equal = horses.map((horse) => ({
      ...horse,
      speed: 6,
      stamina: 6,
      acceleration: 6,
      consistency: 6,
    }));
    const probabilities = estimateProbabilities(equal, 0xabc42, 18_000);
    for (const probability of probabilities)
      expect(Math.abs(probability - 1 / equal.length)).toBeLessThan(0.015);
  });

  test("animation samples cross in the exact persisted order and draw the same podium", async () => {
    const result = simulateRace(horses, 123);
    for (const [index, crossing] of result.finish.entries()) {
      const before = sampleRace(result, crossing.time - 0.001);
      const at = sampleRace(result, crossing.time);
      expect(before.positions[crossing.number - 1]).toBeLessThan(
        result.distance,
      );
      expect(at.positions[crossing.number - 1]).toBe(result.distance);
      expect(at.finished).toEqual(
        result.finish.slice(0, index + 1).map((f) => f.number),
      );
    }
    const image = renderRaceFrame(
      horses,
      result,
      result.snapshots.at(-1)!.time,
      true,
    );
    const metadata = await sharp(image).metadata();
    expect(metadata.width).toBe(RACE_CONFIG.media.width);
    expect(metadata.height).toBe(RACE_CONFIG.media.height);
  });

  test("odds worker matches the pure model", async () => {
    expect(await generateRaceHorses(42)).toEqual(horses);
  });
});

describe("Ciro", () => {
  test("cuando corre, lo hace con su orangután", () => {
    let ciro;
    for (let seed = 1; seed < 5_000 && !ciro; seed++) {
      ciro = createHorses(seed, 4).find((horse) => horse.name === "Ciro");
    }
    expect(ciro?.emoji).toBe("🦧");
  });
});
