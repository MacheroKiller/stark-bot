import type { proto } from "baileys";
import {
  addBottleParticipants,
  buildBottlePrompt,
  getBottleSession,
  isBottleParticipant,
  isDuplicateQuestion,
  pickTwoDistinct,
  rememberBottleQuestion,
  removeBottleParticipants,
  setBottleLastPair,
  startBottleSession,
  stopBottleSession,
} from "../../core/games/bottle";
import { createLlmFromEnv } from "../../core/summary/llm/create-llm.provider";
import { isRetryableLlmError } from "../../core/summary/llm/llm.provider";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import logger from "../../shared/utils/logger/logger";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { isOwner } from "../../shared/utils/owner/owner";
import { withRetry } from "../../shared/utils/retry/with-retry";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "*Bottle*",
  "",
  "`/bottle play @a @b …` — owner: armar partida (podés usar `me`)",
  "`/bottle add @a …` — owner: sumar jugadores (`me` ok)",
  "`/bottle kick @a …` — owner: sacar jugadores (`me` ok)",
  "`/bottle flip` — girar la botella (inscritos u owner)",
  "`/bottle next` — otra pregunta para la *misma* pareja",
  "`/bottle stop` — owner: terminar la partida",
].join("\n");

const MAX_QUESTION_CHARS = 800;
const MIN_PLAYERS = 2;

export class BottleCommand implements CommandHandler {
  command = Commands.BOTTLE;
  description = "Spin-the-bottle party game (owner starts)";
  locked = true;

  async execute(
    message: string,
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupJid, USAGE))) return;

    const parts = message.trim().split(/\s+/).slice(1);
    const sub = (parts[0] ?? "").toLowerCase();

    if (sub === "play") {
      await this.handlePlay(groupJid, userSender, msgObj, message);
      return;
    }
    if (sub === "add") {
      await this.handleAdd(groupJid, userSender, msgObj, message);
      return;
    }
    if (sub === "kick" || sub === "remove") {
      await this.handleKick(groupJid, userSender, msgObj, message);
      return;
    }
    if (sub === "flip") {
      await this.handleSpin(groupJid, userSender, { reusePair: false });
      return;
    }
    if (sub === "next") {
      await this.handleSpin(groupJid, userSender, { reusePair: true });
      return;
    }
    if (sub === "stop") {
      await this.handleStop(groupJid, userSender);
      return;
    }

    await sendMessageToGroup(groupJid, USAGE);
  }

  private async handlePlay(
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
    message?: string,
  ): Promise<void> {
    if (!isOwner(userSender)) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Solo el owner puede usar `/bottle play`.",
      );
      return;
    }

    const mentioned =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid ?? [];
    const args = (message ?? "")
      .trim()
      .split(/\s+/)
      .slice(2)
      .map((p) => p.toLowerCase());
    const includeMe = args.includes("me");
    const participants = uniqueJids([
      ...mentioned,
      ...(includeMe ? [userSender] : []),
    ]);

    if (participants.length < MIN_PLAYERS) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Menciona al menos *2* jugadores (o uno + `me`).\n" + USAGE,
      );
      return;
    }

    startBottleSession(groupJid, participants);
    const list = participants
      .map((jid) => `@${removeLidSuffix(jid)}`)
      .join(", ");

    await sendMessageToGroup(
      groupJid,
      [
        "🍾 *Juego de la botella*",
        "",
        `Jugadores (${participants.length}): ${list}`,
        "",
        "`/bottle flip` · `/bottle next` · `/bottle add` · `/bottle kick`",
        "El owner corta con `/bottle stop`.",
      ].join("\n"),
      participants,
    );
  }

  private async handleAdd(
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
    message?: string,
  ): Promise<void> {
    if (!isOwner(userSender)) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Solo el owner puede usar `/bottle add`.",
      );
      return;
    }

    const session = getBottleSession(groupJid);
    if (!session) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ No hay partida. Arrancá con `/bottle play @a @b …`.",
      );
      return;
    }

    const targets = resolveRosterTargets(userSender, msgObj, message);
    if (targets.length === 0) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Menciona a quién sumar: `/bottle add @user` (o `me`).",
      );
      return;
    }

    const { added, already } = addBottleParticipants(session, targets);
    const lines: string[] = ["🍾 *Roster actualizado*"];
    if (added.length > 0) {
      lines.push(
        `Entraron: ${added.map((j) => `@${removeLidSuffix(j)}`).join(", ")}`,
      );
    }
    if (already.length > 0) {
      lines.push(
        `Ya estaban: ${already.map((j) => `@${removeLidSuffix(j)}`).join(", ")}`,
      );
    }
    lines.push(
      "",
      `Jugadores (${session.participantJids.length}): ${session.participantJids
        .map((j) => `@${removeLidSuffix(j)}`)
        .join(", ")}`,
    );

    await sendMessageToGroup(
      groupJid,
      lines.join("\n"),
      session.participantJids,
    );
  }

  private async handleKick(
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
    message?: string,
  ): Promise<void> {
    if (!isOwner(userSender)) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Solo el owner puede usar `/bottle kick`.",
      );
      return;
    }

    const session = getBottleSession(groupJid);
    if (!session) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ No hay partida. Arrancá con `/bottle play @a @b …`.",
      );
      return;
    }

    const targets = resolveRosterTargets(userSender, msgObj, message);
    if (targets.length === 0) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Menciona a quién sacar: `/bottle kick @user` (o `me`).",
      );
      return;
    }

    const { removed, missing } = removeBottleParticipants(session, targets);
    const mentionAll = uniqueJids([...removed, ...session.participantJids]);
    const lines: string[] = ["🍾 *Roster actualizado*"];
    if (removed.length > 0) {
      lines.push(
        `Salieron: ${removed.map((j) => `@${removeLidSuffix(j)}`).join(", ")}`,
      );
    }
    if (missing.length > 0) {
      lines.push(
        `No estaban: ${missing.map((j) => `@${removeLidSuffix(j)}`).join(", ")}`,
      );
    }

    if (session.participantJids.length < MIN_PLAYERS) {
      stopBottleSession(groupJid);
      lines.push(
        "",
        "Quedaron menos de 2 jugadores → partida terminada. Armá otra con `/bottle play`.",
      );
      await sendMessageToGroup(groupJid, lines.join("\n"), mentionAll);
      return;
    }

    lines.push(
      "",
      `Jugadores (${session.participantJids.length}): ${session.participantJids
        .map((j) => `@${removeLidSuffix(j)}`)
        .join(", ")}`,
    );
    await sendMessageToGroup(groupJid, lines.join("\n"), mentionAll);
  }

  private async handleStop(
    groupJid: string,
    userSender: string,
  ): Promise<void> {
    if (!isOwner(userSender)) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Solo el owner puede usar `/bottle stop`.",
      );
      return;
    }

    if (!stopBottleSession(groupJid)) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ No hay una partida de botella activa.",
      );
      return;
    }

    await sendMessageToGroup(groupJid, "🍾 Partida de botella terminada.");
  }

  private async handleSpin(
    groupJid: string,
    userSender: string,
    opts: { reusePair: boolean },
  ): Promise<void> {
    const session = getBottleSession(groupJid);
    if (!session) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ No hay partida. El owner arranca con `/bottle play @a @b …`.",
      );
      return;
    }

    if (!isBottleParticipant(session, userSender) && !isOwner(userSender)) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Solo los inscritos (o el owner) pueden girar la botella.",
      );
      return;
    }

    if (session.participantJids.length < MIN_PLAYERS) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ Hacen falta al menos 2 jugadores. Pedile al owner otro `/bottle play`.",
      );
      return;
    }

    let jidA: string;
    let jidB: string;
    if (opts.reusePair) {
      if (!session.lastPair) {
        await sendMessageToGroup(
          groupJid,
          "⚠️ Todavía no hay pareja. Usá `/bottle flip` primero.",
        );
        return;
      }
      [jidA, jidB] = session.lastPair;
    } else {
      [jidA, jidB] = pickTwoDistinct(session.participantJids);
      setBottleLastPair(session, [jidA, jidB]);
    }

    const llm = createLlmFromEnv();
    if (!llm.ok) {
      await sendMessageToGroup(
        groupJid,
        "⚠️ La IA no está configurada. Revisá `AI_API_KEY` / `AI_PROVIDER` en el .env.",
      );
      return;
    }

    const labelA = `@${removeLidSuffix(jidA)}`;
    const labelB = `@${removeLidSuffix(jidB)}`;

    await sendMessageToGroup(
      groupJid,
      opts.reusePair
        ? `🍾 Otra para ${labelA} y ${labelB}…`
        : `🍾 La botella apunta a ${labelA} y ${labelB}…`,
      [jidA, jidB],
    );

    try {
      const question = await generateUniqueQuestion({
        provider: llm.provider,
        labelA,
        labelB,
        recentKeys: session.recentQuestionKeys,
        samePairAgain: opts.reusePair,
      });
      rememberBottleQuestion(session, question);
      await sendMessageToGroup(
        groupJid,
        `🔥 ${labelA} × ${labelB}\n\n${question}`,
        [jidA, jidB],
      );
    } catch (error) {
      logger.error("[/bottle] LLM flip failed", {
        groupJid,
        status: llmErrorStatus(error),
      });
      await sendMessageToGroup(
        groupJid,
        "⚠️ No pude inventar la pregunta. Probá de nuevo en un momento.",
      );
    }
  }
}

function uniqueJids(jids: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const jid of jids) {
    if (!jid || seen.has(jid)) continue;
    seen.add(jid);
    out.push(jid);
  }
  return out;
}

/** Mentions + optional `me` after the subcommand (`/bottle add me @x`). */
function resolveRosterTargets(
  userSender: string,
  msgObj: proto.IWebMessageInfo | undefined,
  message: string | undefined,
): string[] {
  const mentioned =
    msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid ?? [];
  const args = (message ?? "")
    .trim()
    .split(/\s+/)
    .slice(2)
    .map((p) => p.toLowerCase());
  const includeMe = args.includes("me");
  return uniqueJids([...mentioned, ...(includeMe ? [userSender] : [])]);
}

function llmErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const status =
    (error as { status?: unknown }).status ??
    (error as { statusCode?: unknown }).statusCode;
  return typeof status === "number" ? status : undefined;
}

async function generateUniqueQuestion(opts: {
  provider: {
    generateText: (p: string, o?: { temperature?: number }) => Promise<string>;
  };
  labelA: string;
  labelB: string;
  recentKeys: readonly string[];
  samePairAgain?: boolean;
}): Promise<string> {
  const labels = { labelA: opts.labelA, labelB: opts.labelB };

  const first = await withRetry(
    () =>
      opts.provider.generateText(
        buildBottlePrompt(labels, opts.recentKeys, {
          samePairAgain: opts.samePairAgain,
        }),
        { temperature: 0.95 },
      ),
    {
      maxAttempts: 4,
      baseDelayMs: 1_500,
      multiplier: 2,
      jitterRatio: 0.2,
      isRetryable: isRetryableLlmError,
    },
  );
  let text = cleanQuestion(first);
  if (text && !isDuplicateQuestion(text, opts.recentKeys)) return text;

  const second = await withRetry(
    () =>
      opts.provider.generateText(
        buildBottlePrompt(labels, opts.recentKeys, {
          retryBecauseDuplicate: true,
          samePairAgain: opts.samePairAgain,
        }),
        { temperature: 1 },
      ),
    {
      maxAttempts: 3,
      baseDelayMs: 1_500,
      multiplier: 2,
      jitterRatio: 0.2,
      isRetryable: isRetryableLlmError,
    },
  );
  text = cleanQuestion(second);
  if (!text) throw new Error("Empty bottle question from LLM");
  if (isDuplicateQuestion(text, opts.recentKeys)) {
    logger.warn("[/bottle] Duplicate question after retry; using anyway");
  }
  return text;
}

function cleanQuestion(raw: string): string {
  let text = raw.trim();
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("“") && text.endsWith("”"))
  ) {
    text = text.slice(1, -1).trim();
  }
  if (text.length > MAX_QUESTION_CHARS) {
    text = text.slice(0, MAX_QUESTION_CHARS - 1).trimEnd() + "…";
  }
  return text;
}
