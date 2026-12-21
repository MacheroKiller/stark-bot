import { describe, expect, test } from "bun:test";
import { pickTwoDistinct } from "./bottle.pick";

describe("pickTwoDistinct", () => {
  test("always returns two distinct JIDs", () => {
    const pool = ["a@lid", "b@lid", "c@lid", "d@lid"];
    for (let i = 0; i < 40; i++) {
      const [x, y] = pickTwoDistinct(pool);
      expect(x).not.toBe(y);
      expect(pool).toContain(x);
      expect(pool).toContain(y);
    }
  });

  test("with two players always returns those two (order may swap)", () => {
    const pool = ["u1@s.whatsapp.net", "u2@s.whatsapp.net"] as const;
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const [x, y] = pickTwoDistinct(pool);
      expect(new Set([x, y])).toEqual(new Set(pool));
      seen.add(`${x}|${y}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(1);
  });

  test("throws with fewer than 2 participants", () => {
    expect(() => pickTwoDistinct([])).toThrow();
    expect(() => pickTwoDistinct(["only"])).toThrow();
  });

  test("uses rng for deterministic picks", () => {
    const pool = ["a", "b", "c"];
    // first call → index 0, second → index 1 (after bump from collision)
    let n = 0;
    const rng = () => {
      const values = [0, 0]; // both floor to 0 → b becomes (0+1)%3 = 1
      return values[n++] ?? 0.9;
    };
    expect(pickTwoDistinct(pool, rng)).toEqual(["a", "b"]);
  });
});
