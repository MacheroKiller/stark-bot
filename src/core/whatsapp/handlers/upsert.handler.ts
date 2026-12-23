import { applicationContainer } from "../../../application.container";
import { RaceIdentityService } from "../../../database/services/RaceService/race.identity";
import type { GroupMetadata, WASocket } from "baileys";
import { HandleCommand } from "../../../commands/handle-command";
import type { Group } from "../../../database/interfaces/group.interface";
import { GroupService } from "../../../database/services/GroupService/group.service";
import { WalletService } from "../../../database/services/WalletService/wallet.service";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import { participantJid } from "../../../shared/utils/jid/identity-map";
import logger from "../../../shared/utils/logger/logger";
import { UserService } from "../../../database/services/UserService/user.service";
import { getOwnerJids } from "../../../shared/utils/owner/owner";
import { sendMessageToGroup } from "../send-message";
import { commandButton } from "../buttons";
import { sendButtons } from "../send-buttons";
import { isGroupAllowedInCurrentEnv } from "../../../shared/utils/env/env";
import { GroupSummaryConfigService } from "../../../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import { MessageHistoryService } from "../../../database/services/MessageHistoryService/messageHistory.service";
import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import { stopGroupActivity } from "../../../commands/config/botToggle.command";
import { GroupCleanupService } from "../../../database/services/GroupCleanupService/group-cleanup.service";
import { rekeyWhatsappIdentity } from "../../../database/services/UserService/user-identity";
import { IdentityResolver } from "../identity";
import { includesSelf } from "../self-jid";
import { processIncomingMessage } from "./upsert/process-one";
import type { UpsertServices } from "./upsert/types";

/** Starting cash granted once when a user joins an approved group. */
const JOIN_CASH_BONUS = 1_000;

/**
 * Listens for incoming WhatsApp messages.
 * Handles commands, gratitude messages, and auto-replies.
 */
export function MessageUpsertEvents(sock: WASocket) {
  const groupService = applicationContainer.resolve(GroupService);
  const handleCommand = applicationContainer.resolve(HandleCommand);
  const userService = applicationContainer.resolve(UserService);
  const walletService = applicationContainer.resolve(WalletService);
  const groupSummaryConfigService = applicationContainer.resolve(
    GroupSummaryConfigService,
  );
  const groupCleanupService = applicationContainer.resolve(GroupCleanupService);
  const messageHistoryService = applicationContainer.resolve(
    MessageHistoryService,
  );
  const raceIdentityService = applicationContainer.resolve(RaceIdentityService);

  const identity = new IdentityResolver({
    pnForLid: (lid) => sock.signalRepository.lidMapping.getPNForLID(lid),
    groupParticipants: async (groupJid) =>
      (await sock.groupMetadata(groupJid)).participants ?? [],
    rekey: (groupJid, from, to) =>
      rekeyWhatsappIdentity(groupJid, from, to, (group, alias, phone) =>
        raceIdentityService.rekeyWallet(group, alias, phone),
      ),
  });

  const services: UpsertServices = {
    groupService,
    handleCommand,
    userService,
    groupSummaryConfigService,
    messageHistoryService,
    identity,
  };

  sock.ev.on("messages.upsert", async ({ messages }) => {
    for (const msg of messages) {
      try {
        await processIncomingMessage(msg, services);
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

      await groupService.findOrCreate(groupBuild);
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
        whatsappId: participantJid(p),
        isAdmin: p.admin != null,
      }));
      await userService.setAdminStatus(groupInfo.id, adminUpdates);
      logger.info(`Admins sincronizados...`);
    } finally {
      registering.delete(groupInfo.id);
    }
  }

  // Subject changes while online; offline ones are caught on connect.
  sock.ev.on("groups.update", async (updates) => {
    for (const update of updates) {
      try {
        const subject = update.subject?.trim();
        if (!update.id || !subject) continue;
        if (!isGroupAllowedInCurrentEnv(update.id)) continue;
        if (await groupService.setName(update.id, subject)) {
          logger.info(`Grupo renombrado: ${update.id}`);
        }
      } catch (error) {
        logger.error("Error procesando groups.update", { error });
      }
    }
  });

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

        if (action === "remove" && includesSelf(participants, sock.user)) {
          await forgetGroup(groupJid, groupService, groupCleanupService);
          return;
        }

        if (action === "add" && includesSelf(participants, sock.user)) {
          await registerJoinedGroup(await sock.groupMetadata(groupJid));
          return;
        }

        // Same ids as when these people write: in LID groups `id` is a LID.
        const idUserList = await identity.resolveParticipants(
          participants,
          groupJid,
        );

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
          await userService.markUsersLeft(groupJid, idUserList);
          logger.info(
            `Usuarios fuera del grupo ${groupJid} (${participants.length})`,
          );
          return;
        }

        if (action === "add") {
          await userService.markUsersReturned(groupJid, idUserList);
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
