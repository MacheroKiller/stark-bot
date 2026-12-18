import type { proto } from "baileys";
import type { CommandHandler } from "../command.interface";
import { Commands } from "../commands.enum";
import { GroupService } from "../../database/services/GroupService/group.service";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import {
  findGroup,
  formatPendingGroups,
  groupLookupErrorText,
} from "../../core/groups/group-lookup";

export class RejectCommand implements CommandHandler {
  command = Commands.REJECT;
  description = "Rechaza un grupo pendiente de registro (OWNER)";
  requiresOwner = true;
  locked = true;

  private readonly groupService = new GroupService();

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const query = message.trim().slice(this.command.length).trim();
    const groups = await this.groupService.findAll();

    if (!query) {
      await sendMessageToGroup(groupSender, formatPendingGroups(groups, this.command));
      return;
    }

    // ---
    // Target group lookup: number from /groups, name or JID
    // ---

    const lookup = findGroup(query, groups);
    if (!lookup.ok) {
      await sendMessageToGroup(groupSender, groupLookupErrorText(lookup, query));
      return;
    }
    const group = lookup.group;
    const targetGroupJid = group.whatsappId;

    await this.groupService.updateStatus(
      targetGroupJid,
      "rejected",
      userSender,
    );
    await sendMessageToGroup(
      groupSender,
      `🚫 Grupo rechazado: *${group.name}*`,
    );
  }
}
