import type { proto } from "baileys";
import { createLlmFromEnv } from "../../core/summary/llm/create-llm.provider";
import { isRetryableLlmError } from "../../core/summary/llm/llm.provider";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import logger from "../../shared/utils/logger/logger";
import { withRetry } from "../../shared/utils/retry/with-retry";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

/** WhatsApp-safe ceiling so long model replies don't fail to send. */
const MAX_REPLY_CHARS = 3500;

const USAGE = [
  "*IA*",
  "",
  "`/ia <pregunta>` — pregunta a la API configurada",
  "",
  "Solo owner.",
].join("\n");

function llmErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const status =
    (error as { status?: unknown }).status ??
    (error as { statusCode?: unknown }).statusCode;
  return typeof status === "number" ? status : undefined;
}

export class IaCommand implements CommandHandler {
  command = Commands.IA;
  description = "Pregunta a la IA (solo owner)";
  requiresOwner = true;
  locked = true;

  async execute(
    message: string,
    chatJid: string,
    _userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const question = message.slice(this.command.length).trim();
    if (!question) {
      await sendMessageToGroup(chatJid, USAGE);
      return;
    }

    const llm = createLlmFromEnv();
    if (!llm.ok) {
      await sendMessageToGroup(
        chatJid,
        "⚠️ La IA no está configurada. Revisa `AI_API_KEY` / `AI_PROVIDER` en el .env.",
      );
      return;
    }

    try {
      const answer = await withRetry(
        () =>
          llm.provider.generateText(
            [
              "Eres un asistente útil dentro de un bot de WhatsApp.",
              "Responde en español, claro y conciso.",
              "No uses markdown pesado (evita tablas y bloques de código largos).",
              "",
              `Pregunta del owner: ${question}`,
            ].join("\n"),
            { temperature: 0.4 },
          ),
        {
          // Interactive command: short backoff, a few attempts.
          maxAttempts: 4,
          baseDelayMs: 1_500,
          multiplier: 2,
          jitterRatio: 0.2,
          isRetryable: isRetryableLlmError,
          onRetry: (attempt, delayMs, error) => {
            logger.warn("[/ia] Transient LLM error — retrying", {
              attempt,
              delayMs,
              status: llmErrorStatus(error),
            });
          },
        },
      );

      const text =
        answer.length > MAX_REPLY_CHARS
          ? `${answer.slice(0, MAX_REPLY_CHARS - 20)}\n\n_(respuesta truncada)_`
          : answer;

      await sendMessageToGroup(chatJid, text);
    } catch (error) {
      logger.error("[/ia] LLM request failed", { error });
      const status = llmErrorStatus(error);
      const hint =
        status === 503
          ? "⚠️ Gemini está saturado ahora. Esperá un momento e intentá de nuevo."
          : "⚠️ No pude obtener respuesta de la IA. Intenta de nuevo.";
      await sendMessageToGroup(chatJid, hint);
    }
  }
}
