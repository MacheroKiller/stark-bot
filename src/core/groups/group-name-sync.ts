import type { Group } from "../../database/interfaces/group.interface";

export interface GroupRename {
  whatsappId: string;
  from: string;
  to: string;
}

/**
 * Brings stored group names in line with their current WhatsApp subjects.
 * `subjects` maps group JID → subject, as WhatsApp reports it now; groups the
 * bot is no longer in (absent from the map) keep their last known name.
 * Returns the groups with fresh names (same order) and what changed.
 */
export async function syncGroupNames<
  T extends Pick<Group, "whatsappId" | "name">,
>(
  groups: readonly T[],
  subjects: ReadonlyMap<string, string | undefined>,
  setName: (whatsappId: string, name: string) => Promise<unknown>,
): Promise<{ groups: T[]; renamed: GroupRename[] }> {
  const renamed: GroupRename[] = [];
  const updated: T[] = [];

  for (const group of groups) {
    const subject = subjects.get(group.whatsappId)?.trim();
    if (!subject || subject === group.name) {
      updated.push(group);
      continue;
    }
    await setName(group.whatsappId, subject);
    renamed.push({
      whatsappId: group.whatsappId,
      from: group.name,
      to: subject,
    });
    updated.push({ ...group, name: subject });
  }

  return { groups: updated, renamed };
}
