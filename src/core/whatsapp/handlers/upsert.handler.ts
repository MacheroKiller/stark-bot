import {
  type GroupMetadata,
  type WAMessage,
  type WASocket,
  type proto,
} from "baileys";
import {
  HandleCommand,
  type ContextMessageDTO,
} from "../../../commands/handle-command";
import type { Group } from "../../../database/interfaces/group.interface";
import { GroupService } from "../../../database/services/GroupService/group.service";
import { WalletService } from "../../../database/services/WalletService/wallet.service";
import {
  extractChatJid,
  isGroupJid,
  removeLidSuffix,
} from "../../../shared/utils/jid/jid";
import logger from "../../../shared/utils/logger/logger";
import { UserService } from "../../../database/services/UserService/user.service";
import { getOwnerJids, isOwner } from "../../../shared/utils/owner/owner";
import {
  deleteMessageInGroup,
  reactToMessage,
  sendMessageToGroup,
} from "../send-message";
import { commandButton, pressedCommandFromMessage } from "../buttons";
import { sendButtons } from "../send-buttons";
import { isGroupAllowedInCurrentEnv } from "../../../shared/utils/env/env";
import { GroupSummaryConfigService } from "../../../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import { MessageHistoryService } from "../../../database/services/MessageHistoryService/messageHistory.service";
import { mimicMessage } from "../../../shared/utils/text/mimic-message";
import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import { announceMessageLeaderChange } from "../../player/message-rank-leader";
import { handleBlackjackButtonPress } from "../../../commands/casino/bj.buttons";
import { handlePendingStickerImage } from "../../../commands/utility/sticker.service";
import {
  isBotEnableCommand,
  stopGroupActivity,
} from "../../../commands/config/botToggle.command";
import { GroupCleanupService } from "../../../database/services/GroupCleanupService/group-cleanup.service";
import { includesSelf } from "../self-jid";
import { rememberMessage } from "../message-cache";

/** Starting cash granted once when a user joins an approved group. */
const JOIN_CASH_BONUS = 1_000;

/**
 * Listens for incoming WhatsApp messages.
 * Handles commands, gratitude messages, and auto-replies.
 */
export function MessageUpsertEvents(sock: WASocket) {
  // Services - Classes
  const groupService = new GroupService();
  const handleCommand = new HandleCommand();
  const userService = new UserService();
  const walletService = new WalletService();
  const groupSummaryConfigService = new GroupSummaryConfigService();
  const groupCleanupService = new GroupCleanupService();
  const messageHistoryService = new MessageHistoryService();

  sock.ev.on("messages.upsert", async ({ messages }) => {
    for (const msg of messages) {
      try {
        // Names / send times for /q (memory only, bounded, expiring).
        if (msg?.message) rememberMessage(msg);
        if (!msg?.message || msg.key?.fromMe) continue;

        // A pressed `cmd:` / `gcmd:` button counts as typing its command.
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
        if (!context) continue;

        // `gcmd:` buttons pressed in a private chat (e.g. /reset confirm sent
        // to the admin's DM) run in their group, with the same checks as if
        // typed there. Inside a group the chat itself is always the target.
        const runsInOtherGroup = !isFromGroup && Boolean(pressed?.groupJid);
        if (runsInOtherGroup) {
          context.groupJid = pressed!.groupJid!;
          // A DM may identify the user by phone while the group knows them by
          // LID (or the other way round): use whichever the group has.
          const alt = msg.key?.remoteJidAlt;
          if (
            alt &&
            !(await userService.findUser(context.groupJid, context.senderJid)) &&
            (await userService.findUser(context.groupJid, alt))
          ) {
            context.senderJid = alt;
          }
        }

        if (
          (isFromGroup || runsInOtherGroup) &&
          !isGroupAllowedInCurrentEnv(context.groupJid)
        )
          continue;

        if (isCommand && !isFromGroup && isOwner(context.senderJid)) {
          await handleCommand.handle(trimmedText, context, msg);
          if (runsInOtherGroup) await reactToMessage(sender, msg.key, "✅");
          continue;
        }

        const group = await groupService.findByWhatsappId(context.groupJid);
        if (!group) {
          logger.warn(`Grupo no registrado: ${context.groupJid}`);
          continue;
        }

        if (group.status !== "approved") {
          if (isCommand && group.status === "pending") {
            await sendMessageToGroup(
              context.groupJid,
              "This groups isn't authorized.",
            );
          }
          continue;
        }

        // /disable bot: the group is ignored entirely (no counting, no
        // moderation, no commands) except for `/enable bot`.
        if (!groupService.isBotEnabled(group)) {
          if (isCommand && isBotEnableCommand(trimmedText)) {
            await handleCommand.handle(trimmedText, context, msg);
          }
          continue;
        }

        if (
          isFromGroup &&
          groupService.isMuted(group, context.senderJid)
        ) {
          await deleteMessageInGroup(
            context.groupJid,
            msg.key,
            context.senderJid,
          );
          continue;
        }

        // /sticker follow-up: next image/video from the same user becomes a sticker.
        if (
          isFromGroup &&
          !isCommand &&
          (msg.message?.imageMessage || msg.message?.videoMessage)
        ) {
          const handledSticker = await handlePendingStickerImage({
            chatJid: context.groupJid,
            senderJid: context.senderJid,
            msg: msg as WAMessage,
          });
          if (handledSticker) continue;
        }

        if (
          isFromGroup &&
          !isCommand &&
          trimmedText &&
          groupService.isMimicked(group, context.senderJid)
        ) {
          const mentionedJids =
            msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.filter(
              (jid): jid is string => Boolean(jid),
            ) ?? [];
          const mimicked = mimicMessage(trimmedText, mentionedJids);
          if (mimicked.text) {
            await sendMessageToGroup(
              context.groupJid,
              mimicked.text,
              mimicked.mentions,
              msg,
            );
          }
        }

        if (isFromGroup && !group.isAnnouncementOnly) {
          await countMessage(group, context, userService);
          await recordMessageForSummary(
            group,
            context,
            extractSummaryText(msg, trimmedText),
            msg,
            groupSummaryConfigService,
            messageHistoryService,
          );
        }
        if (isFromGroup) {
          const handledButton = await handleBlackjackButtonPress(
            context.groupJid,
            context.senderJid,
            msg,
            groupService,
          );
          if (handledButton) continue;
        }

        if (isCommand) {
          await handleCommand.handle(trimmedText, context, msg);
          if (runsInOtherGroup) await reactToMessage(sender, msg.key, "✅");
        }
      } catch (error) {
        logger.error("Error procesando mensaje individual en messages.upsert", {
          error,
        });
      }
    }
  });

  /**
   * Registers a group the bot just joined as `pending` (or refreshes an
   * existing one) and syncs its admins. Owners are notified only for new
   * records. Re-joins arrive both as `groups.upsert` and as an `add` that
   * includes the bot, so concurrent calls for one group are collapsed.
   */
  const registering = new Set<string>();
  async function registerJoinedGroup(groupInfo: GroupMetadata): Promise<void> {
    if (registering.has(groupInfo.id)) return;
    registering.add(groupInfo.id);
    try {
      const existing = await groupService.findByWhatsappId(groupInfo.id);

      const groupBuild: Group = {
        whatsappId: groupInfo.id,
        name: groupInfo.subject,
        status: "pending",
        requestedAt: new Date(),
        casinoEnabled: false,
      };

      await groupService.findOrCreate(groupBuild); // Registrar nuevo
      logger.info(
        `Grupo sincronizado: ${groupBuild.whatsappId} (${groupBuild.name})`,
      );

      if (!existing) {
        await notifyOwnersOfPendingGroup(
          groupBuild,
          groupInfo.participants?.length ?? 0,
          groupService,
        );
      }

      const adminUpdates = (groupInfo.participants ?? []).map((p) => ({
        whatsappId: p.id,
        isAdmin: p.admin != null, // Baileys: "admin" | "superadmin" | undefined
      }));
      await userService.setAdminStatus(groupInfo.id, adminUpdates);
      logger.info(`Admins sincronizados...`);
    } finally {
      registering.delete(groupInfo.id);
    }
  }

  sock.ev.on("groups.upsert", async (groups) => {
    for (const groupInfo of groups) {
      try {
        if (!groupInfo) {
          logger.warn(`Grupo no registrado: ${groupInfo}`);
          continue;
        }
        await registerJoinedGroup(groupInfo);
      } catch (error) {
        logger.error("Error procesando group.upsert", { error });
      }
    }
  });

  sock.ev.on(
    "group-participants.update",
    async ({ id: groupJid, participants, action }) => {
      try {
        if (!isGroupAllowedInCurrentEnv(groupJid)) return;

        // The bot itself was removed (kicked, left, or the group was
        // deleted): forget the group entirely, so adding it back asks for
        // approval again and starts from an empty economy.
        if (action === "remove" && includesSelf(participants, sock.user)) {
          await forgetGroup(groupJid, groupService, groupCleanupService);
          return;
        }

        // The bot was added back to a group it had left.
        if (action === "add" && includesSelf(participants, sock.user)) {
          await registerJoinedGroup(await sock.groupMetadata(groupJid));
          return;
        }

        const idUserList = participants.map((whatssapId) => whatssapId.id);

        if (action === "promote" || action === "demote") {
          const isAdmin = action === "promote";
          await userService.setAdminStatus(
            groupJid,
            idUserList.map((whatsappId) => ({ whatsappId, isAdmin })),
          );
          logger.info(
            `Usuarios sincronizados en ${groupJid} (${participants.length}): ${action}`,
          );
          return;
        }

        if (action === "remove") {
          await userService.deleteUsers(groupJid, idUserList);
          logger.info(
            `Usuarios eliminados de la BD en ${groupJid} (${participants.length})`,
          );
          return;
        }

        if (action === "add") {
          await grantJoinCashBonus(
            groupJid,
            idUserList,
            groupService,
            walletService,
          );
        }
      } catch (error) {
        logger.error("Error procesando group-participants.update", { error });
      }
    },
  );
}

async function forgetGroup(
  groupJid: string,
  groupService: GroupService,
  groupCleanupService: GroupCleanupService,
): Promise<void> {
  const group = await groupService.findByWhatsappId(groupJid);
  await stopGroupActivity(groupJid).catch((error) =>
    logger.error("Stopping group activity failed", { groupJid, error }),
  );
  const removed = await groupCleanupService.purgeGroup(groupJid);
  logger.info(`Bot fuera del grupo ${groupJid}: datos borrados`, removed);

  if (!group) return;
  const text =
    `🗑️ Ya no estoy en *${group.name}*.\n` +
    `Borré el grupo y sus datos (${removed.users} usuarios, ${removed.wallets} billeteras). ` +
    `Si me vuelven a agregar, va a pedir aprobación de nuevo.`;
  for (const ownerJid of getOwnerJids()) {
    await sendMessageToGroup(ownerJid, text);
  }
}

async function grantJoinCashBonus(
  groupJid: string,
  userJids: string[],
  groupService: GroupService,
  walletService: WalletService,
): Promise<void> {
  const group = await groupService.findByWhatsappId(groupJid);
  if (!group || group.status !== "approved") return;
  if (!groupService.isBotEnabled(group)) return;

  const grantedMentions: string[] = [];
  const lines: string[] = [];

  for (const userJid of userJids) {
    try {
      const { granted } = await walletService.tryGrantJoinBonus(
        groupJid,
        userJid,
        JOIN_CASH_BONUS,
      );
      if (!granted) continue;

      grantedMentions.push(userJid);
      lines.push(
        `💰 @${removeLidSuffix(userJid)} received *${formatCopCurrency(JOIN_CASH_BONUS)}* welcome cash.`,
      );
      logger.info("Join cash bonus granted", { groupJid, userJid });
    } catch (error) {
      logger.error("Join cash bonus failed", { groupJid, userJid, error });
    }
  }

  if (lines.length === 0) return;

  await sendMessageToGroup(groupJid, lines.join("\n"), grantedMentions);
}

async function notifyOwnersOfPendingGroup(
  group: Group,
  participantCount: number,
  groupService: GroupService,
) {
  // Same numbering as /groups, so the owner can answer "/approve 7".
  const all = await groupService.findAll();
  const index = all.findIndex((g) => g.whatsappId === group.whatsappId) + 1;
  const ref = index > 0 ? String(index) : group.whatsappId;

  const text =
    `Nuevo grupo pendiente de aprobación:\n\n` +
    `*${index > 0 ? `${index}. ` : ""}${group.name}*\n` +
    `Participantes: ${participantCount}`;

  for (const ownerJid of getOwnerJids()) {
    await sendButtons(ownerJid, {
      body: text,
      footer: "Ver todos: /groups",
      buttons: [
        commandButton("✅ Aprobar", `/approve ${ref}`),
        commandButton("🚫 Rechazar", `/reject ${ref}`),
        commandButton("🔎 Ver detalle", `/groups ${ref}`),
      ],
    });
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

  if (isNewUser?.totalMessagesSent === 1)
    logger.info(`Nuevo participante agregado: ${context.senderJid}`);

  await announceMessageLeaderChange(group.whatsappId);
}

/**
 * Text to store in the weekly-summary log for a message.
 *
 * Plain text is returned as is. For media messages the caption is the only
 * text there is, so it is kept and prefixed with a marker ("[imagen]",
 * "[video]", "[documento]") that tells the model a file came with it — e.g.
 * "[imagen] Consignación hecha!" is a payment proof. A media message with no
 * caption is still logged as just the marker, since the file itself is the
 * evidence.
 *
 * Only used for the summary log: command detection and message counting keep
 * using the original text, so a caption starting with "/" is never treated
 * as a command.
 */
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

/**
 * Logs the message text (and the sender's display name) for the group's
 * weekly summary — only for groups that opted in with /setsummaryprompt.
 * The opt-in check is an in-memory Set lookup, so for every other group this
 * costs nothing and never touches Mongo. Counting and commands behave
 * exactly as before regardless of this.
 *
 * A failure here must never break message processing, so it is contained.
 */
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
