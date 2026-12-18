import { isGroupJid } from "../../shared/utils/jid/jid";

type SendText = (jid: string, text: string) => Promise<unknown>;

/**
 * Ensures the chat is a WhatsApp group. On failure, sends `usage` under the
 * standard group-only preamble and returns false.
 *
 * `send` is optional so injectable command deps can mock it. The default
 * send-message import stays lazy to avoid a cycle with the command registry.
 */
export async function requireGroup(
  jid: string,
  usage: string,
  send?: SendText,
): Promise<boolean> {
  if (isGroupJid(jid)) return true;
  const sendFn =
    send ??
    (await import("../../core/whatsapp/send-message")).sendMessageToGroup;
  await sendFn(jid, "Este comando solo funciona en un grupo.\n" + usage);
  return false;
}
