import { describe, expect, test } from "bun:test";
import { mimicMessage } from "./mimic-message";

describe("mimicMessage", () => {
  test("replaces vowels when nobody is mentioned", () => {
    expect(mimicMessage("hola").text).toBe("hili");
    expect(mimicMessage("hola").mentions).toEqual([]);
  });

  test("keeps the mention jid so WhatsApp tags the person", () => {
    const result = mimicMessage("hola @573212864594", [
      "573212864594@s.whatsapp.net",
    ]);

    expect(result.text).toBe("hili @573212864594");
    expect(result.mentions).toEqual(["573212864594@s.whatsapp.net"]);
  });

  test("rewrites a phone token to the mentioned LID", () => {
    const result = mimicMessage("mira @573212864594", [
      "131065322680461@lid",
    ]);

    expect(result.text).toBe("miri @131065322680461");
    expect(result.mentions).toEqual(["131065322680461@lid"]);
  });

  test("does not turn a plain @number into a mention", () => {
    const result = mimicMessage("llama @999 y @573212864594", [
      "573212864594@lid",
    ]);

    expect(result.text).toBe("llimi @999 y @573212864594");
    expect(result.mentions).toEqual(["573212864594@lid"]);
  });
});