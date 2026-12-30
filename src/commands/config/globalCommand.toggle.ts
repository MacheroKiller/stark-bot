import {
  globalCommandStates,
  globalConfigPage,
  pageOfCommand,
  splitPageArg,
  type ConfigurableCommand,
} from "../../core/menus/command-config.menu";
import type { SendButtonsOptions } from "../../core/whatsapp/send-buttons";
import { GlobalCommandConfigService } from "../../database/services/GlobalCommandConfigService/globalCommandConfig.service";
import { GLOBAL_DISABLE_EXEMPT } from "../command-access";
import type { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

export interface GlobalToggleDeps {
  configService: Pick<
    GlobalCommandConfigService,
    "findAll" | "enable" | "disable"
  >;
  /** Registered commands (lazy: the registry imports this file). */
  commands: () => Promise<readonly ConfigurableCommand[]>;
  send: (jid: string, text: string) => Promise<unknown>;
  sendButtons: (jid: string, options: SendButtonsOptions) => Promise<unknown>;
}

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

/**
 * `/globaldisable` and `/globalenable` (owner). Without a command (or with
 * `pág N`) they open the global menu, where each button switches a command
 * in every group; with `/comando` they switch it and show its page again.
 */
export abstract class GlobalToggleCommand implements CommandHandler {
  abstract command: Commands;
  abstract description: string;
  protected abstract readonly enable: boolean;
  requiresOwner = true;

  private readonly deps: GlobalToggleDeps;

  constructor(deps: Partial<GlobalToggleDeps> = {}) {
    this.deps = {
      configService: new GlobalCommandConfigService(),
      commands: registeredCommands,
      send: defaultSend,
      sendButtons: defaultSendButtons,
      ...deps,
    };
  }

  async execute(
    message: string,
    chatJid: string,
    userSender: string,
  ): Promise<void> {
    const tokens = message.trim().split(/\s+/).slice(1);
    const { rest, page } = splitPageArg(tokens);
    const commands = await this.deps.commands();

    if (rest.length === 0) {
      await this.showPage(chatJid, commands, page ?? 1);
      return;
    }

    const [rawCommand, ...reasonParts] = rest;
    const wanted = `/${rawCommand!.replace(/^\/+/, "").toLowerCase()}`;
    const handler = commands.find((h) => h.command === wanted);
    if (!handler) {
      await this.deps.send(
        chatJid,
        `⚠️ No existe el comando ${wanted}.\nMenú: \`${this.command}\``,
      );
      return;
    }
    if (GLOBAL_DISABLE_EXEMPT.includes(handler.command)) {
      await this.deps.send(
        chatJid,
        `⚠️ ${handler.command} no se puede apagar globalmente: siempre está disponible.`,
      );
      return;
    }

    if (this.enable) {
      await this.deps.configService.enable(handler.command);
    } else {
      await this.deps.configService.disable(
        handler.command,
        userSender,
        reasonParts.join(" ") || undefined,
      );
    }

    const states = globalCommandStates(
      commands,
      await this.deps.configService.findAll(),
    );
    await this.deps.sendButtons(
      chatJid,
      globalConfigPage(
        states,
        pageOfCommand(states, handler.command),
        this.enable
          ? `✅ Listo: ${handler.command} prendido en todos los grupos.`
          : `⛔ Listo: ${handler.command} apagado en todos los grupos.`,
      ),
    );
  }

  private async showPage(
    chatJid: string,
    commands: readonly ConfigurableCommand[],
    page: number,
  ): Promise<void> {
    const states = globalCommandStates(
      commands,
      await this.deps.configService.findAll(),
    );
    await this.deps.sendButtons(chatJid, globalConfigPage(states, page));
  }
}
