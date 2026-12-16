import { describe, expect, test } from "bun:test";
import { createLlmFromEnv } from "./create-llm.provider";
import { GeminiLlmProvider } from "./gemini.provider";
import { OpenAiCompatibleLlmProvider } from "./openai-compatible.provider";

describe("createLlmFromEnv", () => {
  test("fails when no API key is set", () => {
    const result = createLlmFromEnv({} as NodeJS.ProcessEnv);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("AI_API_KEY");
  });

  test("uses Gemini when AI_PROVIDER=gemini", () => {
    const result = createLlmFromEnv({
      AI_PROVIDER: "gemini",
      AI_API_KEY: "key",
      AI_MODEL: "gemini-2.0-flash",
    } as NodeJS.ProcessEnv);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provider).toBeInstanceOf(GeminiLlmProvider);
    expect(result.provider.modelName).toBe("gemini-2.0-flash");
  });

  test("falls back to Gemini from legacy GEMINI_API_KEY", () => {
    const result = createLlmFromEnv({
      GEMINI_API_KEY: "legacy",
      GEMINI_MODEL: "gemini-legacy",
    } as NodeJS.ProcessEnv);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provider).toBeInstanceOf(GeminiLlmProvider);
    expect(result.provider.modelName).toBe("gemini-legacy");
  });

  test("builds OpenAI provider", () => {
    const result = createLlmFromEnv({
      AI_PROVIDER: "openai",
      AI_API_KEY: "sk-test",
      AI_MODEL: "gpt-4o-mini",
    } as NodeJS.ProcessEnv);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provider).toBeInstanceOf(OpenAiCompatibleLlmProvider);
    expect(result.provider.providerName).toBe("openai");
    expect(result.provider.modelName).toBe("gpt-4o-mini");
  });

  test("requires AI_BASE_URL for openai-compatible", () => {
    const result = createLlmFromEnv({
      AI_PROVIDER: "openai-compatible",
      AI_API_KEY: "key",
      AI_MODEL: "llama",
    } as NodeJS.ProcessEnv);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("AI_BASE_URL");
  });

  test("builds openai-compatible with custom base URL", () => {
    const result = createLlmFromEnv({
      AI_PROVIDER: "openai-compatible",
      AI_API_KEY: "key",
      AI_MODEL: "llama-3.3-70b-versatile",
      AI_BASE_URL: "https://api.groq.com/openai/v1",
    } as NodeJS.ProcessEnv);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.provider).toBeInstanceOf(OpenAiCompatibleLlmProvider);
    expect(result.provider.providerName).toBe("openai-compatible");
    expect(result.provider.modelName).toBe("llama-3.3-70b-versatile");
  });

  test("rejects unknown AI_PROVIDER", () => {
    const result = createLlmFromEnv({
      AI_PROVIDER: "claude-raw",
      AI_API_KEY: "key",
    } as NodeJS.ProcessEnv);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("Unknown AI_PROVIDER");
  });
});
