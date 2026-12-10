import { describe, expect, test } from "bun:test";
import { didMessageLeaderChange } from "./message-rank-leader";

describe("didMessageLeaderChange", () => {
  test("avisa solo cuando ya había un líder y cambió", () => {
    expect(didMessageLeaderChange("a", "b")).toBe(true);
    expect(didMessageLeaderChange("a", "a")).toBe(false);
    expect(didMessageLeaderChange(null, "b")).toBe(false);
    expect(didMessageLeaderChange("a", null)).toBe(false);
  });
});
