import type { proto } from "baileys";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { canModerate, getMentionedUser } from "./moderation-target";

export class UnmuteCommand implements CommandHandler {
  command = Commands.UNMUTE;
  description = "Admin/owner: stop deleting messages from a mentioned user";
  locked = true;

  private readonly groupService = new GroupService();
  private readonly userService = new UserService();

  async execute(
    _message: string,
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupJid)) {
      await sendMessageToGroup(
        groupJid,
        "Este comando solo funciona en un grupo.\nUso: `/unmute @user`",
      );
      return;
    }

    if (!(await canModerate(groupJid, userSender, this.userService))) {
      await sendMessageToGroup(
        groupJid,
        "Solo admins u owners pueden usar `/unmute`.",
      );
      return;
    }

    const targetJid = getMentionedUser(msgObj);
    if (!targetJid) {
      await sendMessageToGroup(
        groupJid,
        "Menciona al usuario: `/unmute @user`",
      );
      return;
    }

    const group = await this.groupService.findByWhatsappId(groupJid);
    if (!group) {
      await sendMessageToGroup(groupJid, "Este grupo no está registrado.");
      return;
    }

    if (!this.groupService.isMuted(group, targetJid)) {
      await sendMessageToGroup(
        groupJid,
        `🔊 @${removeLidSuffix(targetJid)} no está muteado.`,
        [targetJid],
      );
      return;
    }

    await this.groupService.removeMuted(groupJid, targetJid);
    await sendMessageToGroup(
      groupJid,
      `🔊 @${removeLidSuffix(targetJid)} desmuteado.`,
      [targetJid],
    );
  }
}
