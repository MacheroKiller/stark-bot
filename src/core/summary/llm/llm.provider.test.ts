import { describe, expect, test } from "bun:test";
import { isRetryableLlmError, LlmHttpError } from "./llm.provider";

describe("isRetryableLlmError", () => {
  test("retries 429 and 5xx", () => {
    expect(isRetryableLlmError(new LlmHttpError("rate", 429))).toBe(true);
    expect(isRetryableLlmError(new LlmHttpError("down", 503))).toBe(true);
    expect(isRetryableLlmError({ status: 502 })).toBe(true);
  });

  test("does not retry 4xx (except 429) or unknown", () => {
    expect(isRetryableLlmError(new LlmHttpError("bad", 400))).toBe(false);
    expect(isRetryableLlmError(new Error("nope"))).toBe(false);
    expect(isRetryableLlmError(null)).toBe(false);
  });
});
