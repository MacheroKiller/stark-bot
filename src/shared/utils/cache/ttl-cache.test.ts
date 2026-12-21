import { describe, expect, test } from "bun:test";
import { TtlCache } from "./ttl-cache";

describe("TtlCache", () => {
  test("expires entries after the TTL", () => {
    let now = 0;
    const cache = new TtlCache<string, number>(
      { ttlMs: 100, maxEntries: 10 },
      () => now,
    );
    cache.set("a", 1);
    expect(cache.get("a")).toBe(1);
    now = 100;
    expect(cache.get("a")).toBeUndefined();
    expect(cache.has("a")).toBe(false);
  });

  test("evicts the least recently used beyond maxEntries", () => {
    const cache = new TtlCache<string, number>({ ttlMs: 1000, maxEntries: 2 });
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a"); // a is now the most recent
    cache.set("c", 3);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.size).toBe(2);
  });

  test("can store null (negative caching) and per-entry TTL", () => {
    let now = 0;
    const cache = new TtlCache<string, null>(
      { ttlMs: 1000, maxEntries: 5 },
      () => now,
    );
    cache.set("x", null, 10);
    expect(cache.has("x")).toBe(true);
    now = 11;
    expect(cache.has("x")).toBe(false);
  });
});
