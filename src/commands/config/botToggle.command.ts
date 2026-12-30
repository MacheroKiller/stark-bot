import type { proto } from "baileys";
import {
  defaultPnForLid,
  type PnForLid,
} from "../../core/users/user-identities";
import { describeUser } from "../../core/users/user-label";
import { lookupName } from "../../core/whatsapp/message-cache";
import type { Group } from "../../database/interfaces/group.interface";
import { GroupService } from "../../database/services/GroupService/group.service";
import logger from "../../shared/utils/logger/logger";
import { getOwnerJids, isOwner } from "../../shared/utils/owner/owner";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

export interface BotToggleDeps {
  groupService: Pick<
    GroupService,
    "findByWhatsappId" | "setBotEnabled" | "findAll"
  >;
  send: (jid: string, text: string) => Promise<unknown>;
  getOwnerJids: () => string[];
  isOwner: (jid: string) => boolean;
  /** LID → phone JID, so the notice shows a real number. */
  pnForLid: PnForLid;
  lookupName: (jid: string) => string | undefined;
  /** Stops anything still running in the group (casino tables). */
  stopGroupActivity: (groupJid: string) => Promise<void>;
}

// send-message and the casino tables reach the WhatsApp client, which
// imports the command registry back: load them lazily (also keeps tests light).
async function defaultSend(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } =
    await import("../../core/whatsapp/send-message");
  return sendMessageToGroup(jid, text);
}

/** Stops the casino tables still running in a group. */
export async function stopGroupActivity(groupJid: string): Promise<void> {
  const [{ sicBoMachine }, { rouletteMachine }, { blackjackMachine }] =
    await Promise.all([
      import("../../core/casino/sic-bo"),
      import("../../core/casino/roulette"),
      import("../../core/casino/blackjack"),
    ]);
  sicBoMachine.stop(groupJid);
  rouletteMachine.stop(groupJid);
  blackjackMachine.stop(groupJid);
}

const DISABLED_TEXT = [
  "⚠️ *Bot apagado en este grupo.*",
  "No voy a contar mensajes, responder comandos, dar recompensas ni mandar resúmenes.",
  "Un admin lo vuelve a prender con `/enable bot`.",
].join("\n");

const ENABLED_TEXT =
  "✅ *Bot activo de nuevo.* Vuelvo a contar mensajes y a responder comandos.";

/**
 * `/enable bot` / `/disable bot`: master switch for one group. While off the
 * message handler ignores everything in the group except `/enable`
 * (see upsert.handler). Admins + owner, not reconfigurable.
 */
abstract class BotToggleCommand implements CommandHandler {
  abstract command: Commands;
  abstract description: string;
  protected abstract readonly enable: boolean;
  requiresAdmin = true;
  locked = true;

  private readonly deps: BotToggleDeps;

  constructor(deps: Partial<BotToggleDeps> = {}) {
    this.deps = {
      groupService: new GroupService(),
      send: defaultSend,
      getOwnerJids,
      isOwner,
      pnForLid: defaultPnForLid,
      lookupName,
      stopGroupActivity,
      ...deps,
    };
  }

  async execute(
    message: string,
    groupJid: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const usage = `Uso: \`${this.command} bot\``;
    const [, target] = message.trim().toLowerCase().split(/\s+/);

    if (!(await requireGroup(groupJid, usage, this.deps.send))) {
      return;
    }
    if (target !== "bot") {
      await this.deps.send(groupJid, usage);
      return;
    }

    const group = await this.deps.groupService.findByWhatsappId(groupJid);
    if (!group) return;

    const currentlyEnabled = group.botEnabled !== false;
    if (currentlyEnabled === this.enable) {
      await this.deps.send(
        groupJid,
        this.enable
          ? "El bot ya está activo en este grupo."
          : "El bot ya está apagado en este grupo.",
      );
      return;
    }

    await this.deps.groupService.setBotEnabled(groupJid, this.enable);
    if (!this.enable) {
      await this.deps
        .stopGroupActivity(groupJid)
        .catch((error) =>
          logger.error("Stopping group activity failed", { groupJid, error }),
        );
    }

    await this.deps.send(groupJid, this.enable ? ENABLED_TEXT : DISABLED_TEXT);
    await this.notifyOwners(group, userSender);
  }

  private async notifyOwners(group: Group, userSender: string): Promise<void> {
    const text = await this.ownerNotice(group, userSender).catch((error) => {
      logger.error("Building the bot-toggle notice failed", { error });
      return `ℹ️ Bot ${this.enable ? "activado" : "apagado"} en *${group.name}*.`;
    });
    for (const ownerJid of this.deps.getOwnerJids()) {
      if (ownerJid === userSender) continue;
      await this.deps
        .send(ownerJid, text)
        .catch((error) =>
          logger.error("Owner bot-toggle notice failed", { error }),
        );
    }
  }

  /** Who did it (name and phone, not a raw LID), what it means, how to undo. */
  private async ownerNotice(group: Group, userSender: string): Promise<string> {
    const [who, groups] = await Promise.all([
      describeUser(userSender, this.deps),
      this.deps.groupService.findAll(),
    ]);
    const role = this.deps.isOwner(userSender) ? "owner" : "admin";
    const index =
      groups.findIndex((g) => g.whatsappId === group.whatsappId) + 1;
    const detail = index > 0 ? `/groups ${index}` : "/groups";

    return [
      this.enable
        ? `✅ *Bot prendido* en *${group.name}*`
        : `⏸️ *Bot apagado* en *${group.name}*`,
      `👤 Por: ${who} (${role})`,
      this.enable
        ? "Vuelve a contar mensajes y a responder comandos."
        : "No cuenta mensajes, no responde comandos ni manda resúmenes hasta que lo prendan.",
      this.enable
        ? `Detalle: \`${detail}\``
        : `Para prenderlo: \`/enable bot\` en el grupo o \`${detail}\``,
    ].join("\n");
  }
}

export class EnableBotCommand extends BotToggleCommand {
  command = Commands.ENABLE;
  description = "Admin/owner: /enable bot vuelve a prender el bot en el grupo";
  protected readonly enable = true;
}

export class DisableBotCommand extends BotToggleCommand {
  command = Commands.DISABLE;
  description =
    "Admin/owner: /disable bot apaga todas las funciones del bot en el grupo";
  protected readonly enable = false;
}

/** True for `/enable …`: the only command processed while the bot is off. */
export function isBotEnableCommand(text: string): boolean {
  const [command] = text.trim().toLowerCase().split(/\s+/);
  return command === Commands.ENABLE;
}
