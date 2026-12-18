import type { proto } from "baileys";
import {
  findGroup,
  formatGroupDetail,
  formatGroupList,
  groupDetailButtons,
  groupListButtons,
  groupLookupErrorText,
} from "../../core/groups/group-lookup";
import { sendButtons as defaultSendButtons } from "../../core/whatsapp/send-buttons";
import type { NativeFlowButton } from "baileys";
import { GroupService } from "../../database/services/GroupService/group.service";
import { GroupSummaryConfigService } from "../../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import { isGroupJid } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

/** jid → participant count, for the groups the bot is currently in. */
export type ParticipatingGroups = Map<string, number>;

export interface GroupsCommandDeps {
  groupService: Pick<GroupService, "findAll">;
  isSummaryEnabled: (groupJid: string) => boolean;
  /** Undefined when WhatsApp can't be asked right now. */
  fetchParticipating: () => Promise<ParticipatingGroups | undefined>;
  send: (jid: string, text: string) => Promise<unknown>;
  sendButtons: typeof defaultSendButtons;
}

const FETCH_TIMEOUT_MS = 8_000;

// Lazy: the WhatsApp client imports the command registry back.
async function defaultFetchParticipating(): Promise<ParticipatingGroups | undefined> {
  try {
    const { whatsappClient } = await import("../../core/whatsapp/client");
    const all = await Promise.race([
      whatsappClient.getSocket().groupFetchAllParticipating(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), FETCH_TIMEOUT_MS),
      ),
    ]);
    return new Map(
      Object.values(all).map((meta) => [meta.id, meta.participants?.length ?? 0]),
    );
  } catch (error) {
    logger.warn("/groups: could not fetch participating groups", { error });
    return undefined;
  }
}

async function defaultSend(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } = await import("../../core/whatsapp/send-message");
  return sendMessageToGroup(jid, text);
}

/**
 * `/groups [número|nombre|jid]` (owner, private chat only): every group the
 * bot knows, or the status and configuration of one of them.
 */
export class GroupsCommand implements CommandHandler {
  command = Commands.GROUPS;
  description = "Owner (privado): lista de grupos o detalle de uno";
  requiresOwner = true;
  locked = true;

  private readonly deps: GroupsCommandDeps;

  constructor(deps: Partial<GroupsCommandDeps> = {}) {
    const summaries = new GroupSummaryConfigService();
    this.deps = {
      groupService: new GroupService(),
      isSummaryEnabled: (jid) => summaries.isEnabled(jid),
      fetchParticipating: defaultFetchParticipating,
      send: defaultSend,
      sendButtons: defaultSendButtons,
      ...deps,
    };
  }

  async execute(
    message: string,
    chatJid: string,
    _userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (isGroupJid(chatJid)) {
      await this.deps.send(chatJid, "🔒 `/groups` solo funciona por privado.");
      return;
    }

    const query = message.trim().slice(this.command.length).trim();
    const [groups, participating] = await Promise.all([
      this.deps.groupService.findAll(),
      this.deps.fetchParticipating(),
    ]);

    if (!query) {
      await this.reply(
        chatJid,
        formatGroupList(groups, participating && new Set(participating.keys())),
        groupListButtons(groups),
      );
      return;
    }

    const lookup = findGroup(query, groups);
    if (!lookup.ok) {
      await this.deps.send(chatJid, groupLookupErrorText(lookup, query));
      return;
    }

    const jid = lookup.group.whatsappId;
    await this.reply(
      chatJid,
      formatGroupDetail(lookup.group, lookup.index, {
        inGroup: participating ? participating.has(jid) : undefined,
        participants: participating?.get(jid),
        summaryEnabled: this.deps.isSummaryEnabled(jid),
      }),
      groupDetailButtons(lookup.group, lookup.index),
    );
  }

  /** Text with buttons; plain text when there are none or they fail. */
  private async reply(
    chatJid: string,
    body: string,
    buttons: NativeFlowButton[],
  ): Promise<void> {
    const sent =
      buttons.length > 0 &&
      (await this.deps.sendButtons(chatJid, { body, buttons, fallback: false }));
    if (!sent) await this.deps.send(chatJid, body);
  }
}
