import type { proto } from "baileys";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import type { Group } from "../../database/interfaces/group.interface";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import {
  defaultPnForLid,
  resolveUserIdentities,
} from "../../core/users/user-identities";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";
import { canModerate, getMentionedUser } from "./moderation-target";

export type MemberFlagOptions = {
  command: string;
  description: string;
  /** Slash command without leading slash, e.g. `mute`. */
  name: string;
  isFlagged: (
    groupService: GroupService,
    group: Group,
    targetJid: string,
  ) => boolean;
  /** Apply the flag change (add or remove). */
  apply: (
    groupService: GroupService,
    groupJid: string,
    targetJid: string,
  ) => Promise<unknown>;
  /**
   * Desired flag state after a successful apply.
   * When `isFlagged` already matches this, send `alreadyMessage` instead.
   */
  wantFlagged: boolean;
  alreadyMessage: (mentionLabel: string) => string;
  successMessage: (mentionLabel: string) => string;
};

/** Shared admin+mention+flag flow for mute/unmute and mimic/unmimic. */
export function memberFlagCommand(
  opts: MemberFlagOptions,
): new () => CommandHandler {
  const usage = `Uso: \`/${opts.name} @user\``;

  return class implements CommandHandler {
    command = opts.command;
    description = opts.description;
    locked = true;

    private readonly groupService = new GroupService();
    private readonly userService = new UserService();

    async execute(
      _message: string,
      groupJid: string,
      userSender: string,
      msgObj?: proto.IWebMessageInfo,
    ): Promise<void> {
      if (!(await requireGroup(groupJid, usage))) return;

      if (!(await canModerate(groupJid, userSender, this.userService))) {
        await sendMessageToGroup(
          groupJid,
          `Solo admins u owners pueden usar \`/${opts.name}\`.`,
        );
        return;
      }

      const mentioned = getMentionedUser(msgObj);
      if (!mentioned) {
        await sendMessageToGroup(
          groupJid,
          `Menciona al usuario: \`/${opts.name} @user\``,
        );
        return;
      }

      const group = await this.groupService.findByWhatsappId(groupJid);
      if (!group) {
        await sendMessageToGroup(groupJid, "Este grupo no está registrado.");
        return;
      }

      // The list may hold the LID (flagged before they wrote) or the phone
      // JID (rekeyed once they wrote): check and clear both.
      const ids = await resolveUserIdentities(mentioned, defaultPnForLid);
      const flagged = ids.all.some((jid) =>
        opts.isFlagged(this.groupService, group, jid),
      );
      const mentionLabel = removeLidSuffix(mentioned);

      if (flagged === opts.wantFlagged) {
        await sendMessageToGroup(
          groupJid,
          opts.alreadyMessage(mentionLabel),
          [mentioned],
        );
        return;
      }

      if (opts.wantFlagged) {
        await opts.apply(this.groupService, groupJid, ids.jid);
      } else {
        for (const jid of ids.all) {
          await opts.apply(this.groupService, groupJid, jid);
        }
      }
      await sendMessageToGroup(
        groupJid,
        opts.successMessage(mentionLabel),
        [mentioned],
      );
    }
  };
}
