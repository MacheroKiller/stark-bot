import { describe, expect, test } from "bun:test";
import {
  defaultQuoteOptions,
  invalidQuoteOptionsText,
  parseQuoteOptions,
  QUOTE_HELP_TEXT,
} from "./quote.options";

describe("parseQuoteOptions", () => {
  test("/quote and /q without options use the defaults (dark sticker)", () => {
    for (const cmd of ["/quote", "/q", "  /Q  "]) {
      const parsed = parseQuoteOptions(cmd);
      expect(parsed).toEqual({ ok: true, options: defaultQuoteOptions() });
    }
    expect(defaultQuoteOptions().theme).toBe("dark");
    expect(defaultQuoteOptions().output).toBe("sticker");
  });

  test("single options", () => {
    const get = (m: string) => {
      const p = parseQuoteOptions(m);
      if (!p.ok) throw new Error("expected ok");
      return p.options;
    };
    expect(get("/q dark").theme).toBe("dark");
    expect(get("/q light").theme).toBe("light");
    expect(get("/q anonymous").anonymous).toBe(true);
    expect(get("/q image").output).toBe("image");
    expect(get("/q reply").includeReply).toBe(true);
    expect(get("/q help").help).toBe(true);
  });

  test("combined options in any order and case", () => {
    const p = parseQuoteOptions("/q ANONYMOUS image Light");
    expect(p).toEqual({
      ok: true,
      options: {
        theme: "light",
        anonymous: true,
        output: "image",
        includeReply: false,
        help: false,
      },
    });
    const q = parseQuoteOptions("/quote dark reply");
    expect(q.ok && q.options.includeReply && q.options.theme === "dark").toBe(
      true,
    );
  });

  test("the last theme wins", () => {
    const p = parseQuoteOptions("/q light dark");
    expect(p.ok && p.options.theme).toBe("dark");
  });

  test("Spanish aliases", () => {
    const p = parseQuoteOptions("/q claro anónimo imagen respuesta");
    expect(p.ok && p.options).toMatchObject({
      theme: "light",
      anonymous: true,
      output: "image",
      includeReply: true,
    });
  });

  test("unknown options are reported", () => {
    const p = parseQuoteOptions("/q blue dark huge");
    expect(p).toEqual({ ok: false, invalid: ["blue", "huge"] });
    const text = invalidQuoteOptionsText(["blue"]);
    expect(text).toContain("`blue`");
    expect(text).toContain("dark");
  });

  test("help text lists every option", () => {
    for (const word of [
      "dark",
      "light",
      "anonymous",
      "image",
      "reply",
      "help",
    ]) {
      expect(QUOTE_HELP_TEXT).toContain(word);
    }
  });
});
