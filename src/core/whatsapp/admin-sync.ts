import type { GroupMetadata } from "baileys";
import { GroupService } from "../../database/services/GroupService/group.service";
import {
  mergeGroupIdentities,
  type WalletRekey,
} from "../../database/services/UserService/user-identity";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupAllowedInCurrentEnv } from "../../shared/utils/env/env";
import {
  aliasOfJid,
  participantJid,
} from "../../shared/utils/jid/identity-map";
import { isLidJid } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";

export interface AdminSyncDeps {
  fetchGroups: () => Promise<Record<string, GroupMetadata>>;
  isRegistered: (groupJid: string) => Promise<boolean>;
  isAllowed: (groupJid: string) => boolean;
  userService: Pick<UserService, "setAdminStatus" | "revokeAdminsExcept">;
  /** Moves data stored under LIDs to the matching phone JIDs. */
  mergeIdentities: (
    groupJid: string,
    pairs: { lid: string; phone: string }[],
  ) => Promise<void>;
}

export interface AdminSyncResult {
  synced: number;
  failed: number;
}

/**
 * Re-reads the admin list of every group the bot participates in and writes
 * it to the users collection. Catches promotions/demotions that happened
 * while the bot was offline (the `group-participants.update` event is not
 * replayed on reconnect).
 *
 * Also moves records left under a LID to the member's phone JID, so nobody
 * keeps two wallets/players.
 *
 * Only groups registered in the DB and allowed in the current env are synced.
 * A failure in one group does not stop the others.
 */
export async function syncGroupAdmins(
  deps: AdminSyncDeps,
): Promise<AdminSyncResult> {
  const groups = Object.values(await deps.fetchGroups());
  const result: AdminSyncResult = { synced: 0, failed: 0 };

  for (const group of groups) {
    try {
      if (!deps.isAllowed(group.id)) continue;
      if (!(await deps.isRegistered(group.id))) continue;

      const participants = group.participants ?? [];
      const updates = participants.map((p) => ({
        whatsappId: participantJid(p),
        isAdmin: p.admin != null, // "admin" | "superadmin" | null/undefined
      }));
      const adminIds = updates
        .filter((u) => u.isAdmin)
        .map((u) => u.whatsappId);

      const pairs = updates.flatMap(({ whatsappId }) => {
        const lid = aliasOfJid(whatsappId);
        return lid && isLidJid(lid) ? [{ lid, phone: whatsappId }] : [];
      });
      await deps.mergeIdentities(group.id, pairs);
      await deps.userService.setAdminStatus(group.id, updates);
      await deps.userService.revokeAdminsExcept(group.id, adminIds);
      result.synced++;
    } catch (error) {
      result.failed++;
      logger.error(`Error sincronizando admins de ${group.id}`, { error });
    }
  }

  return result;
}

/** Builds the production dependencies from a socket-like group fetcher. */
export function defaultAdminSyncDeps(
  fetchGroups: AdminSyncDeps["fetchGroups"],
  walletRekey: WalletRekey,
): AdminSyncDeps {
  const groupService = new GroupService();
  return {
    fetchGroups,
    isRegistered: async (jid) =>
      (await groupService.findByWhatsappId(jid)) != null,
    isAllowed: isGroupAllowedInCurrentEnv,
    userService: new UserService(),
    mergeIdentities: (groupJid, pairs) =>
      mergeGroupIdentities(groupJid, pairs, walletRekey),
  };
}
