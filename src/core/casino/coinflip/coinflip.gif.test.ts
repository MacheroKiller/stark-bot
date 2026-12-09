import { describe, expect, test } from "bun:test";
import {
  landingFlipDegrees,
  spinFramePose,
} from "./coinflip.gif";
import { visibleSideAtAngle } from "./coinflip.svg";

describe("landingFlipDegrees", () => {
  test("head ends on a multiple of 360", () => {
    expect(landingFlipDegrees("head") % 360).toBe(0);
  });

  test("tail ends 180° off head", () => {
    expect(landingFlipDegrees("tail") % 360).toBe(180);
  });
});

describe("spinFramePose", () => {
  test("final frame lands on the winning face", () => {
    const head = spinFramePose("head", 23, 24);
    const tail = spinFramePose("tail", 23, 24);

    expect(visibleSideAtAngle(head.flipAngleDeg)).toBe("head");
    expect(visibleSideAtAngle(tail.flipAngleDeg)).toBe("tail");
  });

  test("coin starts near the ground and rises mid-flight", () => {
    const start = spinFramePose("head", 0, 24);
    const mid = spinFramePose("head", 12, 24);
    const end = spinFramePose("head", 23, 24);

    expect(mid.centerY).toBeLessThan(start.centerY);
    expect(mid.centerY).toBeLessThan(end.centerY);
  });
});
