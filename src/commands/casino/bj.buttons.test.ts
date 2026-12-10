import { describe, expect, test } from "bun:test";
import { parseBjButtonId } from "./bj.buttons.parse";

describe("parseBjButtonId", () => {
  test("lee los botones de pedir carta y quedarse", () => {
    expect(parseBjButtonId("bj:hit")).toBe("hit");
    expect(parseBjButtonId("bj:stand")).toBe("stand");
  });

  test("ignora otros botones", () => {
    expect(parseBjButtonId("yes")).toBeNull();
    expect(parseBjButtonId(undefined)).toBeNull();
  });
});
