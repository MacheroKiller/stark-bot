import type { Group } from "../../../../database/interfaces/group.interface";
import type { GroupService } from "../../../../database/services/GroupService/group.service";
import type { HandleCommand } from "../../../../commands/handle-command";
import { isBotEnableCommand } from "../../../../commands/config/botToggle.command";
import { isGroupAllowedInCurrentEnv } from "../../../../shared/utils/env/env";
import { isOwner } from "../../../../shared/utils/owner/owner";
import { isGroupJid } from "../../../../shared/utils/jid/jid";
import logger from "../../../../shared/utils/logger/logger";
import {
  deleteMessageInGroup,
  reactToMessage,
  sendMessageToGroup,
} from "../../send-message";
import type { ResolvedMessage } from "./resolve-context";

export type GateResult =
  | { kind: "continue"; group: Group }
  | { kind: "stop" };

/**
 * Env allowlist, owner DM commands, group approval, bot toggle, and mute.
 * Returns `stop` when the message should not be processed further.
 */
export async function applyMessageGates(
  resolved: ResolvedMessage,
  groupService: GroupService,
  handleCommand: HandleCommand,
): Promise<GateResult> {
  const {
    isFromGroup,
    runsInOtherGroup,
    isCommand,
    trimmedText,
    context,
    sender,
    msg,
  } = resolved;

  if (
    (isFromGroup || runsInOtherGroup) &&
    !isGroupAllowedInCurrentEnv(context.groupJid)
  ) {
    return { kind: "stop" };
  }

  if (isCommand && !isFromGroup && isOwner(context.senderJid)) {
    await handleCommand.handle(trimmedText, context, msg);
    if (runsInOtherGroup && msg.key) {
      await reactToMessage(sender, msg.key, "✅");
    }
    return { kind: "stop" };
  }

  const group = await groupService.findByWhatsappId(context.groupJid);
  if (!group) {
    // Private chats are never registered groups: ignore them quietly.
    if (isGroupJid(context.groupJid)) {
      logger.warn(`Grupo no registrado: ${context.groupJid}`);
    }
    return { kind: "stop" };
  }

  if (group.status !== "approved") {
    if (isCommand && group.status === "pending") {
      await sendMessageToGroup(
        context.groupJid,
        "This groups isn't authorized.",
      );
    }
    return { kind: "stop" };
  }

  if (!groupService.isBotEnabled(group)) {
    if (isCommand && isBotEnableCommand(trimmedText)) {
      await handleCommand.handle(trimmedText, context, msg);
    }
    return { kind: "stop" };
  }

  if (isFromGroup && groupService.isMuted(group, context.senderJid) && msg.key) {
    await deleteMessageInGroup(
      context.groupJid,
      msg.key,
      context.senderJid,
    );
    return { kind: "stop" };
  }

  return { kind: "continue", group };
}
