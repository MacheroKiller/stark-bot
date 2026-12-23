import type { WAMessage } from "baileys";
import type {
  ContextMessageDTO,
  HandleCommand,
} from "../../../../commands/handle-command";
import type { UserService } from "../../../../database/services/UserService/user.service";
import {
  extractChatJid,
  isGroupJid,
  messageSenderAlt,
} from "../../../../shared/utils/jid/jid";
import { learnIdentity } from "../../../../shared/utils/jid/identity-map";
import { pressedCommandFromMessage } from "../../buttons";
import type { IdentityResolver } from "../../identity";

export type SenderIdentity = Pick<IdentityResolver, "resolveInGroup">;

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
  identity: SenderIdentity,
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

  await stabilizeSenderIdentity(msg, context, identity);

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

/**
 * Prefer phone JIDs for persistence. When Baileys flips LID ↔ PN after a
 * reconnect, data stored under the other id is moved so fishing inventory /
 * wallets are not "lost".
 */
async function stabilizeSenderIdentity(
  msg: WAMessage,
  context: ContextMessageDTO,
  identity: SenderIdentity,
): Promise<void> {
  const primary =
    msg.key?.participant ||
    (!isGroupJid(msg.key?.remoteJid ?? "") ? msg.key?.remoteJid : undefined);
  if (!primary) return;

  const alt = messageSenderAlt(msg);
  learnIdentity(primary, alt);

  context.senderJid = await identity.resolveInGroup(primary, context.groupJid);
  if (alt) await identity.resolveInGroup(alt, context.groupJid);
}
