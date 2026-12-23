import type { GroupMetadata } from "baileys";
import { syncGroupNames } from "../groups/group-name-sync";
import { GroupService } from "../../database/services/GroupService/group.service";
import { isGroupAllowedInCurrentEnv } from "../../shared/utils/env/env";

/**
 * Stores the current WhatsApp subject of every registered group the bot is
 * in. Catches renames that happened while the bot was offline
 * (`groups.update` is not replayed on reconnect). Returns how many changed.
 */
export async function syncStoredGroupNames(
  fetchGroups: () => Promise<Record<string, GroupMetadata>>,
  groupService: Pick<GroupService, "findAll" | "setName"> = new GroupService(),
): Promise<number> {
  const [groups, all] = await Promise.all([
    groupService.findAll(),
    fetchGroups(),
  ]);
  const subjects = new Map(
    Object.values(all)
      .filter((meta) => isGroupAllowedInCurrentEnv(meta.id))
      .map((meta) => [meta.id, meta.subject]),
  );
  const { renamed } = await syncGroupNames(groups, subjects, (jid, name) =>
    groupService.setName(jid, name),
  );
  return renamed.length;
}
