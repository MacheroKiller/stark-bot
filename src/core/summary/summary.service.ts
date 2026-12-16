import logger from "../../shared/utils/logger/logger";
import { withRetry } from "../../shared/utils/retry/with-retry";
import {
  isRetryableLlmError,
  type LlmProvider,
} from "./llm/llm.provider";

/**
 * Used when a group has no usable prompt of its own. Must keep both
 * placeholders.
 */
export const DEFAULT_PROMPT_TEMPLATE = `Eres un asistente que resume la actividad semanal de un grupo de WhatsApp.
Fecha del informe: {{CURRENT_DATE}}

Analiza las siguientes conversaciones de la semana e identifica los temas
principales, tareas realizadas, problemas reportados, pendientes y
decisiones tomadas. Genera un resumen organizado por categorías, en
español, listo para enviarse directamente por WhatsApp (sin markdown
pesado, usa emojis con moderación para los títulos de sección).

Conversaciones de la semana:
{{WEEKLY_HISTORY}}`;

export interface WeeklySummaryInput {
  groupName: string;
  currentDate: string;
  weeklyHistory: string;
  /**
   * Prompt of the group (GroupSummaryConfig.promptTemplate), with the
   * placeholders {{CURRENT_DATE}} and {{WEEKLY_HISTORY}}. Falls back to
   * DEFAULT_PROMPT_TEMPLATE when missing or malformed.
   */
  promptTemplate?: string | null;
}

export interface SummaryServiceConfig {
  /** Injected LLM (Gemini, OpenAI, Groq, OpenRouter, …). */
  provider: LlmProvider;
  /**
   * Sampling temperature. Defaults to 0.2: the report extracts facts from a
   * chat, so we want (almost) the same output for the same input instead of
   * creative variation between runs.
   */
  temperature?: number;
  /** Retry overrides — mostly useful for tests. */
  retry?: {
    maxAttempts?: number;
    baseDelayMs?: number;
  };
}

/** @deprecated Prefer isRetryableLlmError from ./llm/llm.provider */
export const isRetryableGeminiError = isRetryableLlmError;

export class SummaryService {
  private readonly provider: LlmProvider;
  private readonly temperature: number;
  private readonly maxAttempts: number;
  private readonly baseDelayMs: number;

  constructor(config: SummaryServiceConfig) {
    this.provider = config.provider;
    this.temperature = config.temperature ?? 0.2;
    this.maxAttempts = config.retry?.maxAttempts ?? 4;
    // Runs in a background weekly job: nobody waits on it, so a long
    // backoff (30s → 2min → 8min) is fine and gives the API time to recover.
    this.baseDelayMs = config.retry?.baseDelayMs ?? 30_000;
  }

  /** Model in use — stored next to each generated report. */
  get modelName(): string {
    return this.provider.modelName;
  }

  /**
   * Calls the configured LLM and returns a WhatsApp-ready summary.
   * Transient errors (429, 5xx) are retried with backoff; any other error
   * is thrown immediately.
   */
  async generateWeeklySummary(input: WeeklySummaryInput): Promise<string> {
    const prompt = this.buildPrompt(input);

    logger.info(
      `[SummaryService] Generating summary for ${input.groupName} (provider=${this.provider.providerName}, model=${this.provider.modelName})`,
    );

    const result = await withRetry(
      () =>
        this.provider.generateText(prompt, {
          temperature: this.temperature,
        }),
      {
        maxAttempts: this.maxAttempts,
        baseDelayMs: this.baseDelayMs,
        multiplier: 4,
        jitterRatio: 0.2,
        isRetryable: isRetryableLlmError,
        onRetry: (attempt, delayMs, error) => {
          const status =
            (error as { status?: unknown })?.status ??
            (error as { statusCode?: unknown })?.statusCode;
          logger.warn(
            `[SummaryService] Attempt ${attempt} failed (status=${status}) for ${input.groupName}. Retrying in ${Math.round(delayMs / 1000)}s...`,
          );
        },
      },
    );

    logger.info(`[SummaryService] Summary generated (${result.length} chars)`);

    return result;
  }

  private buildPrompt(input: WeeklySummaryInput): string {
    const custom = input.promptTemplate?.trim();
    const hasPlaceholders =
      !!custom &&
      custom.includes("{{CURRENT_DATE}}") &&
      custom.includes("{{WEEKLY_HISTORY}}");

    if (custom && !hasPlaceholders) {
      // /setsummaryprompt already validates this on save; this only guards
      // against a document edited by hand in Mongo.
      logger.warn(
        `[SummaryService] Prompt of ${input.groupName} is missing required placeholders — using the default prompt`,
      );
    }

    const template = hasPlaceholders ? custom : DEFAULT_PROMPT_TEMPLATE;

    return template
      .replace(/{{CURRENT_DATE}}/g, input.currentDate)
      .replace(/{{WEEKLY_HISTORY}}/g, input.weeklyHistory);
  }
}
