import type { WAMessage } from "baileys";
import type {
  ContextMessageDTO,
  HandleCommand,
} from "../../../../commands/handle-command";
import type { UserService } from "../../../../database/services/UserService/user.service";
import {
  extractChatJid,
  isGroupJid,
} from "../../../../shared/utils/jid/jid";
import { pressedCommandFromMessage } from "../../buttons";

export type ResolvedMessage = {
  msg: WAMessage;
  trimmedText: string;
  sender: string;
  isFromGroup: boolean;
  isCommand: boolean;
  context: ContextMessageDTO;
  runsInOtherGroup: boolean;
};

export async function resolveMessageContext(
  msg: WAMessage,
  handleCommand: HandleCommand,
  userService: UserService,
): Promise<ResolvedMessage | null> {
  const pressed = pressedCommandFromMessage(msg);

  const text =
    pressed?.command ||
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption ||
    "";

  const trimmedText = text.trim();
  const sender = extractChatJid(msg);
  const isFromGroup = isGroupJid(sender);
  const isCommand = trimmedText.startsWith("/");

  const context = handleCommand.getContext(msg);
  if (!context) return null;

  const runsInOtherGroup = !isFromGroup && Boolean(pressed?.groupJid);
  if (runsInOtherGroup) {
    context.groupJid = pressed!.groupJid!;
    const key = msg.key as { remoteJidAlt?: string };
    const alt = key.remoteJidAlt;
    if (
      alt &&
      !(await userService.findUser(context.groupJid, context.senderJid)) &&
      (await userService.findUser(context.groupJid, alt))
    ) {
      context.senderJid = alt;
    }
  }

  return {
    msg,
    trimmedText,
    sender,
    isFromGroup,
    isCommand,
    context,
    runsInOtherGroup,
  };
}
