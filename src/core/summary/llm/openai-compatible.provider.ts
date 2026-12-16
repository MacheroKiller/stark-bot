import { LlmHttpError, type LlmProvider } from "./llm.provider";

const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

type ChatCompletionResponse = {
  choices?: Array<{ message?: { content?: string | null } | null } | null>;
};

/**
 * OpenAI Chat Completions API shape.
 * Works with OpenAI, Groq, OpenRouter, DeepSeek, Together, Ollama, etc.
 * when `baseUrl` points at a compatible `/v1` endpoint.
 */
export class OpenAiCompatibleLlmProvider implements LlmProvider {
  readonly providerName: string;
  readonly modelName: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(opts: {
    apiKey: string;
    model?: string;
    baseUrl?: string;
    /** Log label; defaults to "openai-compatible". */
    providerName?: string;
  }) {
    this.apiKey = opts.apiKey;
    this.modelName = opts.model?.trim() || DEFAULT_OPENAI_MODEL;
    this.baseUrl = (opts.baseUrl?.trim() || DEFAULT_OPENAI_BASE_URL).replace(
      /\/+$/,
      "",
    );
    this.providerName = opts.providerName ?? "openai-compatible";
  }

  async generateText(
    prompt: string,
    options?: { temperature?: number },
  ): Promise<string> {
    const url = `${this.baseUrl}/chat/completions`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        temperature: options?.temperature ?? 0.2,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new LlmHttpError(
        `${this.providerName} HTTP ${response.status}: ${body.slice(0, 300)}`,
        response.status,
      );
    }

    const data = (await response.json()) as ChatCompletionResponse;
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error(`${this.providerName} returned an empty response`);
    }
    return text;
  }
}
