import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import type { SKRSContext2D } from "@napi-rs/canvas";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { RACE_CONFIG } from "./race.config";
import type { Horse, RaceResult } from "./race.types";

const WIDTH = 960;
const HEIGHT = 540;
const START = 329;
const FINISH = 887;
const FONT_DIR = join(import.meta.dir, "../../../../assets/fonts");
for (const file of ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf"]) {
  const path = join(FONT_DIR, file);
  if (existsSync(path)) GlobalFonts.registerFromPath(path, "Race Sans");
}

type Context = SKRSContext2D;
function box(
  ctx: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  radius = 0,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}
function label(
  ctx: Context,
  value: string,
  x: number,
  y: number,
  size: number,
  color = "#f7f2dd",
  bold = false,
  align: "left" | "right" | "center" = "left",
) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? "bold " : ""}${size}px Race Sans, DejaVu Sans, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(value, x, y);
}
function polygon(ctx: Context, points: [number, number][], color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) =>
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
  );
  ctx.closePath();
  ctx.fill();
}
function ellipse(
  ctx: Context,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Original side-view horse and jockey. The feet animate independently of the track position. */
function gallop(
  ctx: Context,
  horse: Horse,
  x: number,
  y: number,
  phase: number,
  running: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.88, 0.88);
  ellipse(ctx, -5, 19, 34, 5, "#00000029");
  const stride = running ? Math.sin(phase) * 11 : 0;
  const swing = running ? Math.cos(phase) * 5 : 0;
  const bounce = running ? Math.abs(Math.sin(phase)) * 3 : 0;
  ctx.translate(0, -bounce);
  const coats = [
    ["#966340", "#4b3027", "#d6a175"],
    ["#645f60", "#302f35", "#a3a2a0"],
    ["#e2d7c4", "#9d8d81", "#f4e7db"],
    ["#b95835", "#6a372c", "#d88b68"],
    ["#4c3c3b", "#27232c", "#92827b"],
    ["#d8ad6c", "#896542", "#eed5a0"],
  ] as const;
  const [coat, dark, muzzle] = coats[horse.number - 1]!;
  // Far legs, tail, body and nearer legs, in that painting order.
  for (const [hip, offset] of [
    [-17, -stride],
    [12, stride],
  ] as const) {
    polygon(
      ctx,
      [
        [hip, 2],
        [hip + 6, 3],
        [hip + offset, 17],
        [hip + offset - 6, 19],
      ],
      dark,
    );
  }
  polygon(
    ctx,
    [
      [-29, -8],
      [-42, -13 + swing],
      [-50, -7 + swing],
      [-38, -4],
      [-33, 3],
    ],
    dark,
  );
  ellipse(ctx, -5, -4, 29, 14, coat);
  polygon(
    ctx,
    [
      [11, 1],
      [13, -14],
      [25, -30],
      [35, -25],
      [30, -7],
      [21, 7],
    ],
    coat,
  );
  polygon(
    ctx,
    [
      [18, -18],
      [25, -32],
      [35, -27],
      [26, -11],
    ],
    dark,
  );
  polygon(
    ctx,
    [
      [24, -27],
      [24, -37],
      [31, -29],
      [35, -36],
      [36, -25],
    ],
    coat,
  );
  ellipse(ctx, 35, -20, 16, 9, coat);
  ellipse(ctx, 46, -17, 7, 5, muzzle);
  ellipse(ctx, 35, -24, 2.2, 2.2, "#1c1e21");
  for (const [hip, offset] of [
    [-20, stride],
    [13, -stride],
  ] as const) {
    polygon(
      ctx,
      [
        [hip - 3, 3],
        [hip + 5, 4],
        [hip + offset + 3, 19],
        [hip + offset - 5, 19],
      ],
      coat,
    );
    box(ctx, hip + offset - 5, 17, 9, 5, dark, 2);
  }
  box(ctx, -17, -15, 26, 20, horse.color, 4);
  label(ctx, String(horse.number), -4, -5, 15, "#172a2b", true, "center");
  // Jockey leaning forwards.
  polygon(
    ctx,
    [
      [-12, -14],
      [-5, -32],
      [9, -30],
      [18, -16],
      [8, -14],
      [0, -24],
      [-2, -12],
    ],
    horse.color,
  );
  ellipse(ctx, 8, -36, 8, 8, "#f5caa1");
  ellipse(ctx, 8, -40, 10, 6, horse.color);
  box(ctx, 12, -38, 10, 3, horse.color, 1);
  ctx.restore();
}

export function sampleRace(result: RaceResult, time: number) {
  const frames = result.snapshots;
  const last = frames.at(-1)!;
  const right = frames.findIndex((frame) => frame.time >= time);
  if (right <= 0) return right === 0 ? frames[0]! : last;
  const a = frames[right - 1]!;
  const b = frames[right]!;
  const factor = (time - a.time) / (b.time - a.time);
  const finished = result.finish
    .filter((finish) => finish.time <= time)
    .map((finish) => finish.number);
  const positions = a.positions.map((position, i) => {
    const crossing = result.finish.find((finish) => finish.number === i + 1)!;
    if (crossing.time <= time) return result.distance;
    if (crossing.time < b.time)
      return (
        position +
        ((result.distance - position) * (time - a.time)) /
          (crossing.time - a.time)
      );
    return position + (b.positions[i]! - position) * factor;
  });
  return {
    time,
    positions,
    speeds: a.speeds.map((s, i) =>
      finished.includes(i + 1) ? 0 : s + (b.speeds[i]! - s) * factor,
    ),
    finished,
  };
}

export function renderRaceFrame(
  horses: readonly Horse[],
  result: RaceResult,
  time: number,
  podium = false,
  elapsed = 0,
): Buffer {
  const { width, height } = RACE_CONFIG.media;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.scale(width / WIDTH, height / HEIGHT);
  box(ctx, 0, 0, WIDTH, HEIGHT, "#142e35");
  // Header and progress indicator.
  label(ctx, "STARK  /  HIPÓDROMO", 29, 31, 20, "#aed3cd", true);
  label(
    ctx,
    podium ? "RESULTADOS" : `CARRERA · ${time.toFixed(1)} s`,
    931,
    31,
    20,
    "#f7f2dd",
    true,
    "right",
  );
  const trackTop = 88;
  const laneHeight = 400 / horses.length;
  const frame = sampleRace(result, time);
  box(ctx, 28, 52, 904, 8, "#38535a", 4);
  box(
    ctx,
    28,
    52,
    904 * (podium ? 1 : Math.max(...frame.positions) / result.distance),
    8,
    "#f4b942",
    4,
  );
  if (!podium) {
    label(ctx, "SALIDA", START, 76, 13, "#aed3cd", true, "center");
    label(ctx, "META", FINISH, 76, 13, "#f4b942", true, "center");
    horses.forEach((horse, index) => {
      const top = trackTop + index * laneHeight;
      box(
        ctx,
        28,
        top,
        904,
        laneHeight - 2,
        index % 2 ? "#b58c63" : "#cda579",
        7,
      );
      box(ctx, 28, top, 202, laneHeight - 2, "#23454b", 7);
      box(ctx, 37, top + laneHeight / 2 - 19, 36, 36, horse.color, 8);
      label(
        ctx,
        String(horse.number),
        55,
        top + laneHeight / 2,
        20,
        "#142e35",
        true,
        "center",
      );
      label(ctx, horse.name, 82, top + laneHeight / 2, 16, "#fff5db", true);
      for (let x = 320; x < FINISH; x += 75)
        box(ctx, x, top + laneHeight - 6, 34, 2, "#ffffff40");
    });
    box(ctx, START - 1, trackTop, 3, laneHeight * horses.length - 2, "#f7f2dd");
    for (let row = 0; row < Math.ceil(400 / 10); row++) {
      for (let col = 0; col < 2; col++)
        box(
          ctx,
          FINISH + col * 7,
          trackTop + row * 10,
          7,
          10,
          (row + col) % 2 ? "#142e35" : "#fff4da",
        );
    }
    horses.forEach((horse, index) => {
      const finished = frame.finished.indexOf(horse.number);
      const x =
        START +
        ((FINISH - START) * frame.positions[index]!) / result.distance -
        40;
      const y = trackTop + laneHeight * (index + 0.6);
      gallop(
        ctx,
        horse,
        x,
        y,
        elapsed * 20 + index * 0.7,
        finished < 0 && time > 0,
      );
      if (finished >= 0) {
        box(ctx, 903, y - 18, 27, 26, "#142e35", 5);
        label(
          ctx,
          String(finished + 1),
          916,
          y - 5,
          16,
          "#fff4da",
          true,
          "center",
        );
      }
    });
    label(ctx, `DISTANCIA  ${result.distance} m`, 28, 513, 17, "#aed3cd", true);
    label(
      ctx,
      `EN META  ${frame.finished.length}/${horses.length}`,
      932,
      513,
      17,
      "#aed3cd",
      true,
      "right",
    );
  } else {
    const medals = ["#f4b942", "#c7d6dc", "#d89362"];
    result.finish.forEach((finish, index) => {
      const horse = horses.find((h) => h.number === finish.number)!;
      const y = 92 + index * (405 / horses.length);
      box(
        ctx,
        28,
        y,
        904,
        405 / horses.length - 7,
        index === 0 ? "#37585a" : "#24464a",
        10,
      );
      box(
        ctx,
        39,
        y + 8,
        47,
        405 / horses.length - 23,
        medals[index] ?? "#8aa5a6",
        7,
      );
      label(
        ctx,
        String(index + 1),
        63,
        y + (405 / horses.length - 7) / 2,
        23,
        "#142e35",
        true,
        "center",
      );
      gallop(ctx, horse, 151, y + (405 / horses.length - 7) * 0.66, 0, false);
      label(
        ctx,
        `#${horse.number}  ${horse.name}`,
        222,
        y + (405 / horses.length - 7) / 2,
        25,
        "#fff4da",
        true,
      );
      label(
        ctx,
        `${finish.time.toFixed(2)} s`,
        905,
        y + (405 / horses.length - 7) / 2,
        22,
        "#aed3cd",
        true,
        "right",
      );
    });
    label(ctx, "CLASIFICACIÓN FINAL", 480, 514, 17, "#aed3cd", true, "center");
  }
  return canvas.toBuffer("image/png");
}
