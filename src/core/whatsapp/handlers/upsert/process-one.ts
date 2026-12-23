import type { Group } from "../../../../database/interfaces/group.interface";
import type { ContextMessageDTO } from "../../../../commands/handle-command";
import type { UserService } from "../../../../database/services/UserService/user.service";
import type { GroupSummaryConfigService } from "../../../../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import type { MessageHistoryService } from "../../../../database/services/MessageHistoryService/messageHistory.service";
import type { proto, WAMessage } from "baileys";
import { handlePendingStickerImage } from "../../../../commands/media/sticker.service";
import { handleBlackjackButtonPress } from "../../../../commands/casino/bj.buttons";
import { mimicMessage } from "../../../../shared/utils/text/mimic-message";
import logger from "../../../../shared/utils/logger/logger";
import { reactToMessage, sendMessageToGroup } from "../../send-message";
import { identityResolver } from "../../identity";
import { rememberMessage } from "../../message-cache";
import { applyMessageGates } from "./gates";
import { resolveMessageContext } from "./resolve-context";
import type { UpsertServices } from "./types";

export async function processIncomingMessage(
  msg: proto.IWebMessageInfo,
  services: UpsertServices,
): Promise<void> {
  if (msg?.message) rememberMessage(msg);
  if (!msg?.message || msg.key?.fromMe || !msg.key) return;

  const waMsg = msg as WAMessage;
  const resolved = await resolveMessageContext(
    waMsg,
    services.handleCommand,
    services.userService,
  );
  if (!resolved) return;

  const gated = await applyMessageGates(
    resolved,
    services.groupService,
    services.handleCommand,
  );
  if (gated.kind === "stop") return;

  const { group } = gated;
  const {
    isFromGroup,
    isCommand,
    trimmedText,
    context,
    runsInOtherGroup,
    sender,
  } = resolved;

  if (
    isFromGroup &&
    !isCommand &&
    (waMsg.message?.imageMessage || waMsg.message?.videoMessage)
  ) {
    const handledSticker = await handlePendingStickerImage({
      chatJid: context.groupJid,
      senderJid: context.senderJid,
      msg: waMsg,
    });
    if (handledSticker) return;
  }

  if (
    isFromGroup &&
    !isCommand &&
    trimmedText &&
    services.groupService.isMimicked(group, context.senderJid)
  ) {
    const mentionedJids =
      waMsg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.filter(
        (jid): jid is string => Boolean(jid),
      ) ?? [];
    const mimicked = mimicMessage(trimmedText, mentionedJids);
    if (mimicked.text) {
      await sendMessageToGroup(
        context.groupJid,
        mimicked.text,
        mimicked.mentions,
        waMsg,
      );
    }
  }

  if (isFromGroup && !group.isAnnouncementOnly) {
    await countMessage(group, context, services.userService);
    await recordMessageForSummary(
      group,
      context,
      extractSummaryText(waMsg, trimmedText),
      waMsg,
      services.groupSummaryConfigService,
      services.messageHistoryService,
    );
  }

  if (isFromGroup) {
    const handledButton = await handleBlackjackButtonPress(
      context.groupJid,
      context.senderJid,
      waMsg,
      services.groupService,
    );
    if (handledButton) return;
  }

  if (isCommand) {
    const commandMsg = await identityResolver.withCanonicalMentions(
      waMsg,
      context.groupJid,
    );
    await services.handleCommand.handle(trimmedText, context, commandMsg);
    if (runsInOtherGroup) await reactToMessage(sender, waMsg.key, "✅");
  }
}

async function countMessage(
  group: Group,
  context: ContextMessageDTO,
  userService: UserService,
) {
  const isNewUser = await userService.findOrCreateAndIncrement(
    context.senderJid,
    group.whatsappId,
  );

  if (isNewUser?.totalMessagesSent === 1) {
    logger.info(`Nuevo participante agregado: ${context.senderJid}`);
  }
}

function extractSummaryText(
  msg: proto.IWebMessageInfo,
  plainText: string,
): string {
  if (plainText) return plainText;

  const message = msg.message;
  if (!message) return "";

  const media: Array<[string, string | null | undefined, boolean]> = [
    ["[imagen]", message.imageMessage?.caption, !!message.imageMessage],
    ["[video]", message.videoMessage?.caption, !!message.videoMessage],
    [
      "[documento]",
      message.documentMessage?.caption,
      !!message.documentMessage,
    ],
  ];

  for (const [marker, caption, present] of media) {
    if (!present) continue;
    const trimmedCaption = caption?.trim();
    return trimmedCaption ? `${marker} ${trimmedCaption}` : marker;
  }

  return "";
}

async function recordMessageForSummary(
  group: Group,
  context: ContextMessageDTO,
  text: string,
  msg: proto.IWebMessageInfo,
  groupSummaryConfigService: GroupSummaryConfigService,
  messageHistoryService: MessageHistoryService,
) {
  if (!groupSummaryConfigService.isEnabled(group.whatsappId)) return;

  try {
    const timestamp = msg.messageTimestamp
      ? new Date(Number(msg.messageTimestamp) * 1000)
      : new Date();

    await messageHistoryService.record(
      group.whatsappId,
      context.senderJid,
      msg.pushName,
      text,
      timestamp,
    );
  } catch (error) {
    logger.error("Error guardando mensaje para el informe semanal", { error });
  }
}
