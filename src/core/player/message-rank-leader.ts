import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { sendMessageToGroup } from "../whatsapp/send-message";

export function didMessageLeaderChange(
  previousJid: string | null | undefined,
  nextJid: string | null | undefined,
): boolean {
  if (!previousJid || !nextJid) return false;
  return previousJid !== nextJid;
}

/** Announces when the first place of the message ranking changes. */
export async function announceMessageLeaderChange(
  groupJid: string,
  groupService: GroupService = new GroupService(),
  userService: UserService = new UserService(),
): Promise<void> {
  try {
    const leader = await userService.getMessageLeader(groupJid);
    if (!leader) return;

    const group = await groupService.findByWhatsappId(groupJid);
    if (!group) return;

    const previous = group.messageRankLeaderJid;
    if (!previous) {
      await groupService.setMessageRankLeaderIfMissing(
        groupJid,
        leader.whatsappId,
      );
      return;
    }

    if (!didMessageLeaderChange(previous, leader.whatsappId)) return;

    const claimed = await groupService.replaceMessageRankLeader(
      groupJid,
      previous,
      leader.whatsappId,
    );
    if (!claimed) return;

    await sendMessageToGroup(
      groupJid,
      `👑 @${removeLidSuffix(leader.whatsappId)} ahora es el top 1 del ranking de mensajes, con *${leader.totalMessagesSent}* mensajes. Antes lo tenía @${removeLidSuffix(previous)}.`,
      [leader.whatsappId, previous],
    );
  } catch (error) {
    logger.error("Message rank leader announcement failed", {
      groupJid,
      error,
    });
  }
}
