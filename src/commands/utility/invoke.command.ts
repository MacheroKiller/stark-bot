import type { proto } from "baileys";
import { placeVoiceCall } from "../../core/whatsapp/call-manager";
import {
  classifyInvokeCallEnd,
  invokeCallEndText,
} from "../../core/whatsapp/invoke-call-end";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { includesSelf, type SelfIds } from "../../core/whatsapp/self-jid";
import logger from "../../shared/utils/logger/logger";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "*INVOKE*",
  "",
  "`/invoke @usuario` — inicia una *llamada de voz* a ese usuario",
  "`/invoke me` — te llama a vos (prueba temporal)",
  "",
  "Solo admins / owner.",
].join("\n");

async function defaultSelfIds(): Promise<SelfIds | undefined> {
  try {
    const { whatsappClient } = await import("../../core/whatsapp/client");
    return whatsappClient.getSocket().user ?? undefined;
  } catch {
    return undefined;
  }
}

export class InvokeCommand implements CommandHandler {
  command = Commands.INVOKE;
  description = "Llamar por voz a un usuario (admin/owner)";
  requiresAdmin = true;
  locked = true;

  constructor(
    private readonly selfIds: () => Promise<SelfIds | undefined> = defaultSelfIds,
  ) {}

  async execute(
    message: string,
    chatJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(chatJid, USAGE))) return;

    const arg = message.trim().split(/\s+/).slice(1)[0]?.toLowerCase();
    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    // TEMP: `/invoke me` self-call for testing the invoke audio clip.
    const targetJid = arg === "me" ? userSender : mentionedJid;

    if (!targetJid) {
      await sendMessageToGroup(chatJid, USAGE);
      return;
    }

    // Mentioning the bot would make it call itself.
    if (includesSelf([targetJid], await this.selfIds())) {
      await sendMessageToGroup(chatJid, "🤖 No me puedo llamar a mí mismo.");
      return;
    }

    const tag = `@${removeLidSuffix(targetJid)}`;

    try {
      await placeVoiceCall(targetJid, {
        onActive: async () => {
          await sendMessageToGroup(
            chatJid,
            `✅ ${tag} contestó la llamada.`,
            [targetJid],
          );
        },
        onEnded: async ({ previousStatus, endReason }) => {
          const kind = classifyInvokeCallEnd({ previousStatus, endReason });
          if (!kind) return;
          await sendMessageToGroup(
            chatJid,
            invokeCallEndText(kind, tag),
            [targetJid],
          );
        },
      });
      await sendMessageToGroup(
        chatJid,
        `📞 Llamando a ${tag}…`,
        [targetJid],
      );
    } catch (error) {
      logger.error("[/invoke] Failed to place voice call", {
        error,
        targetJid,
      });
      await sendMessageToGroup(
        chatJid,
        `⚠️ No pude llamar a ${tag}. Probá de nuevo en un momento.`,
        [targetJid],
      );
    }
  }
}
