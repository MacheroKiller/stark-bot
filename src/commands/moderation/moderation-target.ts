import type { proto } from "baileys";
import type { UserService } from "../../database/services/UserService/user.service";
import { isOwner } from "../../shared/utils/owner/owner";

export function getMentionedUser(
  msgObj?: proto.IWebMessageInfo,
): string | undefined {
  return msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
}

export async function canModerate(
  groupJid: string,
  senderJid: string,
  userService: UserService,
): Promise<boolean> {
  if (isOwner(senderJid)) return true;
  const user = await userService.findUser(groupJid, senderJid);
  return user?.isAdmin === true;
}
