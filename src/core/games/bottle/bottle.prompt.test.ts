import { describe, expect, test } from "bun:test";
import { buildBottlePrompt } from "./bottle.prompt";

describe("buildBottlePrompt", () => {
  test("includes both labels and avoid list", () => {
    const p = buildBottlePrompt(
      { labelA: "@111", labelB: "@222" },
      ["ya usada una"],
    );
    expect(p).toContain("@111");
    expect(p).toContain("@222");
    expect(p).toContain("ya usada una");
    expect(p).toContain("rioplatense");
    expect(p).toContain("NO están juntos");
  });

  test("retry flag adds distinct instruction", () => {
    const p = buildBottlePrompt(
      { labelA: "@a", labelB: "@b" },
      [],
      { retryBecauseDuplicate: true },
    );
    expect(p).toContain("COMPLETAMENTE distinta");
  });

  test("samePairAgain asks for a different prompt", () => {
    const p = buildBottlePrompt(
      { labelA: "@a", labelB: "@b" },
      [],
      { samePairAgain: true },
    );
    expect(p).toContain("MISMA pareja");
  });
});
