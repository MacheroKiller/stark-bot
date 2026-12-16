/**
 * Minimal text-generation contract for weekly summaries.
 * Providers can wrap Gemini, OpenAI, Groq, OpenRouter, Ollama, etc.
 */
export interface LlmProvider {
  /** Model id reported next to each generated report. */
  readonly modelName: string;
  /** Provider label for logs (e.g. "gemini", "openai-compatible"). */
  readonly providerName: string;
  generateText(
    prompt: string,
    options?: { temperature?: number },
  ): Promise<string>;
}

/** HTTP statuses that are usually transient across LLM APIs. */
export const RETRYABLE_HTTP_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

/**
 * Duck-typed retry check for SDK / fetch errors that carry a numeric `status`
 * or `statusCode`.
 */
export function isRetryableLlmError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const status =
    (error as { status?: unknown }).status ??
    (error as { statusCode?: unknown }).statusCode;
  return typeof status === "number" && RETRYABLE_HTTP_STATUS_CODES.has(status);
}

export class LlmHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "LlmHttpError";
  }
}
