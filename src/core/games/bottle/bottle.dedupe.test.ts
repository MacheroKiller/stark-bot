import { describe, expect, test } from "bun:test";
import { isDuplicateQuestion, questionKey } from "./bottle.dedupe";

describe("bottle dedupe", () => {
  test("questionKey collapses case and whitespace", () => {
    expect(questionKey("  Qué  pasa  SI  ")).toBe("qué pasa si");
  });

  test("same normalized phrase is duplicate", () => {
    const recent = [questionKey("¿A le roba un beso a B?")];
    expect(isDuplicateQuestion("¿a le roba un beso a b?", recent)).toBe(true);
    expect(isDuplicateQuestion("  ¿A   le roba un beso a B?  ", recent)).toBe(
      true,
    );
  });

  test("different phrase is not duplicate", () => {
    const recent = [questionKey("beso en la mejilla")];
    expect(isDuplicateQuestion("confesá tu crush", recent)).toBe(false);
  });

  test("empty text counts as duplicate", () => {
    expect(isDuplicateQuestion("   ", [])).toBe(true);
  });
});
