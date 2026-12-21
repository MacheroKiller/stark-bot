import type { proto } from "baileys";
import type { CommandHandler } from "../command.interface";
import { Commands } from "../commands.enum";
import { GroupService } from "../../database/services/GroupService/group.service";
import { sendButtons } from "../../core/whatsapp/send-buttons";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import {
  findGroup,
  formatPendingGroups,
  pendingGroupButtons,
  groupLookupErrorText,
} from "../../core/groups/group-lookup";

export class ApproveCommand implements CommandHandler {
  command = Commands.APPROVE;
  description = "Approves a pending group registration (OWNER)";
  requiresOwner = true;
  locked = true;

  private readonly groupService = new GroupService();

  // ---
  // Command execution
  // ---

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const query = message.trim().slice(this.command.length).trim();
    const groups = await this.groupService.findAll();

    if (!query) {
      const list = formatPendingGroups(groups, this.command);
      const buttons = pendingGroupButtons(groups, this.command, "✅");
      const sent =
        buttons.length > 0 &&
        (await sendButtons(groupSender, {
          body: list,
          buttons,
          fallback: false,
        }));
      if (!sent) await sendMessageToGroup(groupSender, list);
      return;
    }

    // ---
    // Target group lookup: number from /groups, name or JID
    // ---

    const lookup = findGroup(query, groups);
    if (!lookup.ok) {
      await sendMessageToGroup(
        groupSender,
        groupLookupErrorText(lookup, query),
      );
      return;
    }
    const group = lookup.group;
    const targetGroupJid = group.whatsappId;

    if (group.status === "approved") {
      await sendMessageToGroup(groupSender, "Este grupo ya está aprobado.");
      return;
    }

    // ---
    // Group approval
    // ---

    await this.groupService.updateStatus(
      targetGroupJid,
      "approved",
      userSender,
    );

    await sendMessageToGroup(groupSender, `✅ Grupo aprobado: *${group.name}*`);
    await sendMessageToGroup(
      targetGroupJid,
      "Hello! This group has been approved. Use /help to see the available commands.",
    );
  }
}
