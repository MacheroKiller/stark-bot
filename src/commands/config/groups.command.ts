import type { proto } from "baileys";
import {
  findGroup,
  formatGroupDetail,
  formatGroupList,
  groupDetailButtons,
  groupListButtons,
  groupLookupErrorText,
  parseGroupPage,
} from "../../core/groups/group-lookup";
import { syncGroupNames } from "../../core/groups/group-name-sync";
import { sendButtons as defaultSendButtons } from "../../core/whatsapp/send-buttons";
import type { NativeFlowButton } from "baileys";
import type { Group } from "../../database/interfaces/group.interface";
import { GroupService } from "../../database/services/GroupService/group.service";
import { GroupSummaryConfigService } from "../../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import { isGroupJid } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

/** What WhatsApp reports now about a group the bot is in. */
export interface ParticipatingGroup {
  participants: number;
  subject?: string;
}

/** jid → current data, for the groups the bot is currently in. */
export type ParticipatingGroups = Map<string, ParticipatingGroup>;

export interface GroupsCommandDeps {
  groupService: Pick<GroupService, "findAll" | "setName">;
  isSummaryEnabled: (groupJid: string) => boolean;
  /** Undefined when WhatsApp can't be asked right now. */
  fetchParticipating: () => Promise<ParticipatingGroups | undefined>;
  send: (jid: string, text: string) => Promise<unknown>;
  sendButtons: typeof defaultSendButtons;
}

const FETCH_TIMEOUT_MS = 8_000;

// Lazy: the WhatsApp client imports the command registry back.
async function defaultFetchParticipating(): Promise<
  ParticipatingGroups | undefined
> {
  try {
    const { whatsappClient } = await import("../../core/whatsapp/client");
    const all = await Promise.race([
      whatsappClient.getSocket().groupFetchAllParticipating(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), FETCH_TIMEOUT_MS),
      ),
    ]);
    return new Map(
      Object.values(all).map((meta) => [
        meta.id,
        { participants: meta.participants?.length ?? 0, subject: meta.subject },
      ]),
    );
  } catch (error) {
    logger.warn("/groups: could not fetch participating groups", { error });
    return undefined;
  }
}

async function defaultSend(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } =
    await import("../../core/whatsapp/send-message");
  return sendMessageToGroup(jid, text);
}

/**
 * `/groups [número|nombre|jid|pag n]` (owner, private chat only): every group
 * the bot knows, 5 per page, or the status and configuration of one of them.
 * Stored names are refreshed from WhatsApp on every call.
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
    const [stored, participating] = await Promise.all([
      this.deps.groupService.findAll(),
      this.deps.fetchParticipating(),
    ]);
    const groups = await this.freshNames(stored, participating);

    const page = query ? parseGroupPage(query) : 1;
    if (page !== undefined) {
      await this.reply(
        chatJid,
        formatGroupList(
          groups,
          participating && new Set(participating.keys()),
          page,
        ),
        groupListButtons(groups, page),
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
        participants: participating?.get(jid)?.participants,
        summaryEnabled: this.deps.isSummaryEnabled(jid),
      }),
      groupDetailButtons(lookup.group, lookup.index),
    );
  }

  /** Groups renamed in WhatsApp get their new name stored (best effort). */
  private async freshNames(
    groups: Group[],
    participating: ParticipatingGroups | undefined,
  ): Promise<Group[]> {
    if (!participating) return groups;
    try {
      const subjects = new Map(
        [...participating].map(([jid, info]) => [jid, info.subject]),
      );
      const result = await syncGroupNames(groups, subjects, (jid, name) =>
        this.deps.groupService.setName(jid, name),
      );
      return result.groups;
    } catch (error) {
      logger.warn("/groups: could not refresh group names", { error });
      return groups;
    }
  }

  /** Text with buttons; plain text when there are none or they fail. */
  private async reply(
    chatJid: string,
    body: string,
    buttons: NativeFlowButton[],
  ): Promise<void> {
    const sent =
      buttons.length > 0 &&
      (await this.deps.sendButtons(chatJid, {
        body,
        buttons,
        fallback: false,
      }));
    if (!sent) await this.deps.send(chatJid, body);
  }
}
