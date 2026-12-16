import { GeminiLlmProvider } from "./gemini.provider";
import type { LlmProvider } from "./llm.provider";
import { OpenAiCompatibleLlmProvider } from "./openai-compatible.provider";

export type AiProviderId = "gemini" | "openai" | "openai-compatible";

export type CreateLlmFromEnvResult =
  | { ok: true; provider: LlmProvider }
  | { ok: false; reason: string };

function normalizeProviderId(raw: string | undefined): AiProviderId | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (value === "gemini" || value === "google") return "gemini";
  if (value === "openai") return "openai";
  if (
    value === "openai-compatible" ||
    value === "compatible" ||
    value === "openai_compatible"
  ) {
    return "openai-compatible";
  }
  return null;
}

/**
 * Builds an LLM provider from env.
 *
 * Preferred:
 *   AI_PROVIDER=gemini|openai|openai-compatible
 *   AI_API_KEY=...
 *   AI_MODEL=...
 *   AI_BASE_URL=https://api.openai.com/v1   (openai / openai-compatible)
 *
 * Backwards compatible:
 *   GEMINI_API_KEY / GEMINI_MODEL still work when AI_* is unset.
 */
export function createLlmFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): CreateLlmFromEnvResult {
  const apiKey = env.AI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      reason:
        "AI_API_KEY (or legacy GEMINI_API_KEY) is not set — weekly summary disabled",
    };
  }

  const explicit = normalizeProviderId(env.AI_PROVIDER);
  const providerId: AiProviderId =
    explicit ??
    (env.GEMINI_API_KEY && !env.AI_API_KEY ? "gemini" : "openai-compatible");

  if (env.AI_PROVIDER && !explicit) {
    return {
      ok: false,
      reason: `Unknown AI_PROVIDER="${env.AI_PROVIDER}". Use gemini, openai, or openai-compatible.`,
    };
  }

  const model = env.AI_MODEL?.trim() || env.GEMINI_MODEL?.trim();
  const baseUrl = env.AI_BASE_URL?.trim();

  switch (providerId) {
    case "gemini":
      return {
        ok: true,
        provider: new GeminiLlmProvider({ apiKey, model }),
      };
    case "openai":
      return {
        ok: true,
        provider: new OpenAiCompatibleLlmProvider({
          apiKey,
          model,
          baseUrl: baseUrl || "https://api.openai.com/v1",
          providerName: "openai",
        }),
      };
    case "openai-compatible":
      if (!baseUrl) {
        return {
          ok: false,
          reason:
            'AI_PROVIDER=openai-compatible requires AI_BASE_URL (e.g. https://api.groq.com/openai/v1)',
        };
      }
      return {
        ok: true,
        provider: new OpenAiCompatibleLlmProvider({
          apiKey,
          model,
          baseUrl,
          providerName: "openai-compatible",
        }),
      };
  }
}
