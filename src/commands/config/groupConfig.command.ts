import type { NativeFlowButton } from "baileys";
import {
  findGroup,
  groupLookupErrorText,
  parseGroupConfigArgs,
} from "../../core/groups/group-lookup";
import {
  groupCommandDetail,
  groupCommandStates,
  groupConfigPage,
  splitPageArg,
  type ConfigurableCommand,
} from "../../core/menus/command-config.menu";
import { commandButton, MAX_QUICK_REPLIES } from "../../core/whatsapp/buttons";
import type { SendButtonsOptions } from "../../core/whatsapp/send-buttons";
import type { Group } from "../../database/interfaces/group.interface";
import { GlobalCommandConfigService } from "../../database/services/GlobalCommandConfigService/globalCommandConfig.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { GROUP_OVERRIDE_EXEMPT } from "../command-access";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "Uso: `/groupconfig [grupo]` — menú de comandos del grupo",
  "`/groupconfig [grupo] /comando enable|disable [admin|public]`",
  "<grupo>: número de `/groups`, nombre o JID. Dentro del grupo se puede omitir.",
  "Ej: `/groupconfig 2` · `/groupconfig Familia /sticker enable public`",
].join("\n");

export interface GroupConfigDeps {
  groupService: Pick<
    GroupService,
    "findByWhatsappId" | "findAll" | "setCommandOverride"
  >;
  globalConfigs: Pick<GlobalCommandConfigService, "findAll">;
  /** Registered commands (lazy: the registry imports this file). */
  commands: () => Promise<readonly ConfigurableCommand[]>;
  send: (jid: string, text: string) => Promise<unknown>;
  sendButtons: (jid: string, options: SendButtonsOptions) => Promise<unknown>;
}

// send-message reaches the WhatsApp client, which imports the registry back.
async function defaultSend(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } =
    await import("../../core/whatsapp/send-message");
  return sendMessageToGroup(jid, text);
}

async function defaultSendButtons(
  jid: string,
  options: SendButtonsOptions,
): Promise<unknown> {
  const { sendButtons } = await import("../../core/whatsapp/send-buttons");
  return sendButtons(jid, options);
}

async function registeredCommands(): Promise<readonly ConfigurableCommand[]> {
  const { handlers } = await import("../command.registry");
  return handlers;
}

type Request =
  | { kind: "menu"; groupQuery: string; page: number }
  | { kind: "detail"; groupQuery: string; command: string }
  | {
      kind: "set";
      groupQuery: string;
      command: string;
      action: "enable" | "disable";
      requiresAdmin?: boolean;
    };

/** `[grupo] [pág N]` → menu, `[grupo] /cmd` → detail, `… enable|disable` → set. */
export function parseGroupConfigRequest(message: string): Request | null {
  const tokens = message.trim().split(/\s+/).slice(1);
  const commandIndex = tokens.findIndex((t) => t.startsWith("/"));

  if (commandIndex < 0) {
    const { rest, page } = splitPageArg(tokens);
    return { kind: "menu", groupQuery: rest.join(" "), page: page ?? 1 };
  }
  if (commandIndex === tokens.length - 1) {
    return {
      kind: "detail",
      groupQuery: tokens.slice(0, commandIndex).join(" "),
      command: tokens[commandIndex]!.toLowerCase(),
    };
  }
  const args = parseGroupConfigArgs(message);
  return args ? { kind: "set", ...args } : null;
}

/**
 * `/groupconfig` (owner): a paged menu of the group's commands with their
 * state and access; each command opens a detail with buttons to switch it
 * on/off and between admins/public. Typed `enable|disable` still works.
 */
export class GroupConfigCommand implements CommandHandler {
  command = Commands.GROUPCONFIG;
  description = "Owner: menú para configurar los comandos de un grupo";
  requiresOwner = true;
  locked = true;

  private readonly deps: GroupConfigDeps;

  constructor(deps: Partial<GroupConfigDeps> = {}) {
    this.deps = {
      groupService: new GroupService(),
      globalConfigs: new GlobalCommandConfigService(),
      commands: registeredCommands,
      send: defaultSend,
      sendButtons: defaultSendButtons,
      ...deps,
    };
  }

  async execute(message: string, chatJid: string): Promise<void> {
    const request = parseGroupConfigRequest(message);
    if (!request) {
      await this.deps.send(chatJid, USAGE);
      return;
    }

    const target = await this.resolveGroup(request.groupQuery, chatJid);
    if (!target) return;

    const commands = await this.deps.commands();
    const states = async (group: Group) =>
      groupCommandStates(
        commands,
        group.commandOverrides,
        await this.deps.globalConfigs.findAll(),
      );

    if (request.kind === "menu") {
      const menu = groupConfigPage(target, await states(target), request.page);
      await this.deps.sendButtons(chatJid, menu);
      return;
    }

    const handler = commands.find((h) => h.command === request.command);
    if (!handler) {
      await this.deps.send(
        chatJid,
        `⚠️ No existe el comando ${request.command}.`,
      );
      return;
    }
    if (GROUP_OVERRIDE_EXEMPT.includes(handler.command)) {
      await this.deps.send(
        chatJid,
        `⚠️ ${request.command} no se puede configurar: siempre está disponible.`,
      );
      return;
    }
    if (handler.requiresOwner) {
      await this.deps.send(
        chatJid,
        `⚠️ ${request.command} es solo del owner: no se configura por grupo.`,
      );
      return;
    }

    let notice: string | undefined;
    let group = target;
    if (request.kind === "set") {
      if (handler.locked && request.requiresAdmin !== undefined) {
        await this.deps.send(
          chatJid,
          `⚠️ ${request.command} está bloqueado: su nivel de acceso no se puede cambiar.`,
        );
        return;
      }
      // Toggling alone keeps the access level set earlier.
      const previous = target.commandOverrides?.[handler.command];
      const override = {
        enabled: request.action === "enable",
        requiresAdmin: request.requiresAdmin ?? previous?.requiresAdmin,
      };
      await this.deps.groupService.setCommandOverride(
        target.whatsappId,
        handler.command,
        override,
      );
      group = {
        ...target,
        commandOverrides: {
          ...target.commandOverrides,
          [handler.command]: override,
        },
      };
      notice = `${override.enabled ? "✅" : "🚫"} Listo: ${handler.command} ${override.enabled ? "prendido" : "apagado"} en *${target.name}*.`;
    }

    const all = await states(group);
    const state = all.find((s) => s.command === handler.command);
    if (!state) return;
    const detail = groupCommandDetail(group, state, all);
    await this.deps.sendButtons(chatJid, {
      body: notice ? `${notice}\n\n${detail.body}` : detail.body,
      buttons: detail.buttons,
    });
  }

  /** The group named, or the current one; otherwise explains and offers groups. */
  private async resolveGroup(
    query: string,
    chatJid: string,
  ): Promise<Group | null> {
    if (!query && isGroupJid(chatJid)) {
      return this.deps.groupService.findByWhatsappId(chatJid);
    }

    const groups = await this.deps.groupService.findAll();
    if (!query) {
      await this.offerGroups(chatJid, groups);
      return null;
    }
    const lookup = findGroup(query, groups);
    if (!lookup.ok) {
      await this.deps.send(chatJid, groupLookupErrorText(lookup, query));
      return null;
    }
    return lookup.group;
  }

  private async offerGroups(chatJid: string, groups: Group[]): Promise<void> {
    const approved = groups
      .map((group, i) => ({ group, index: i + 1 }))
      .filter(({ group }) => group.status === "approved")
      .slice(0, MAX_QUICK_REPLIES);
    if (approved.length === 0) {
      await this.deps.send(chatJid, USAGE);
      return;
    }
    const buttons: NativeFlowButton[] = approved.map(({ group, index }) =>
      commandButton(
        `${index}. ${group.name}`,
        `/groupconfig ${group.whatsappId}`,
      ),
    );
    await this.deps.sendButtons(chatJid, {
      body: `⚙️ ¿Qué grupo querés configurar?\n\n${USAGE}`,
      buttons,
    });
  }
}
