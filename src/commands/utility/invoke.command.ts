import type { proto } from "baileys";
import { placeVoiceCall } from "../../core/whatsapp/call-manager";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import logger from "../../shared/utils/logger/logger";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*INVOKE*",
  "",
  "`/invoke @usuario` — inicia una *llamada de voz* a ese usuario",
  "",
  "Solo admins / owner.",
].join("\n");

export class InvokeCommand implements CommandHandler {
  command = Commands.INVOKE;
  description = "Llamar por voz a un usuario (admin/owner)";
  requiresAdmin = true;
  locked = true;

  async execute(
    _message: string,
    chatJid: string,
    _userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(chatJid)) {
      await sendMessageToGroup(
        chatJid,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const targetJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (!targetJid) {
      await sendMessageToGroup(chatJid, USAGE);
      return;
    }

    const tag = `@${removeLidSuffix(targetJid)}`;

    try {
      await placeVoiceCall(targetJid, {
        speakText: "va jugar o que perro triple hijueputa",
        onActive: async () => {
          await sendMessageToGroup(
            chatJid,
            `✅ ${tag} contestó la llamada.`,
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
