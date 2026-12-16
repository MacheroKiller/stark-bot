import { GoogleGenAI } from "@google/genai";
import type { LlmProvider } from "./llm.provider";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export class GeminiLlmProvider implements LlmProvider {
  readonly providerName = "gemini";
  readonly modelName: string;
  private readonly ai: GoogleGenAI;

  constructor(opts: { apiKey: string; model?: string }) {
    this.ai = new GoogleGenAI({ apiKey: opts.apiKey });
    this.modelName = opts.model?.trim() || DEFAULT_GEMINI_MODEL;
  }

  async generateText(
    prompt: string,
    options?: { temperature?: number },
  ): Promise<string> {
    const response = await this.ai.models.generateContent({
      model: this.modelName,
      contents: prompt,
      config: { temperature: options?.temperature ?? 0.2 },
    });

    const result = response.text?.trim();
    if (!result) {
      throw new Error("Gemini returned an empty response");
    }
    return result;
  }
}
