import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import {
  findGroup,
  groupLookupErrorText,
  parseGroupConfigArgs,
} from "../../core/groups/group-lookup";
import type { Group } from "../../database/interfaces/group.interface";
import { GroupService } from "../../database/services/GroupService/group.service";
import { isGroupJid } from "../../shared/utils/jid/jid";
import { handlers } from "../command.registry";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "Uso: `/groupconfig <grupo> /comando enable|disable [admin|public]`",
  "<grupo>: número de `/groups`, nombre o JID. Dentro del grupo se puede omitir.",
  "Ej: `/groupconfig 2 /casino disable` · `/groupconfig Familia /sticker enable public`",
].join("\n");

/** Commands that must stay reachable in every group. */
const NOT_CONFIGURABLE: string[] = [Commands.ENABLE, Commands.DISABLE];

export class GroupConfigCommand implements CommandHandler {
  command = Commands.GROUPCONFIG;
  description = "Configures a command for a specific group (OWNER)";
  requiresOwner = true;
  locked = true;

  private readonly groupService = new GroupService();

  async execute(message: string, chatJid: string): Promise<void> {
    const args = parseGroupConfigArgs(message);
    if (!args) {
      await sendMessageToGroup(chatJid, USAGE);
      return;
    }

    // ---
    // Target group: identifier, or the current group when omitted
    // ---

    let target: Group | null;
    if (!args.groupQuery && isGroupJid(chatJid)) {
      target = await this.groupService.findByWhatsappId(chatJid);
      if (!target) return;
    } else {
      const lookup = findGroup(
        args.groupQuery,
        await this.groupService.findAll(),
      );
      if (!lookup.ok) {
        await sendMessageToGroup(
          chatJid,
          groupLookupErrorText(lookup, args.groupQuery),
        );
        return;
      }
      target = lookup.group;
    }

    // ---
    // Command lookup and validation
    // ---

    const targetHandler = handlers.find((h) => h.command === args.command);
    if (!targetHandler) {
      await sendMessageToGroup(
        chatJid,
        `⚠️ No existe el comando ${args.command}.`,
      );
      return;
    }

    if (NOT_CONFIGURABLE.includes(targetHandler.command)) {
      await sendMessageToGroup(
        chatJid,
        `⚠️ ${args.command} no se puede configurar: siempre está disponible.`,
      );
      return;
    }

    if (targetHandler.locked && args.requiresAdmin !== undefined) {
      await sendMessageToGroup(
        chatJid,
        `⚠️ ${args.command} está bloqueado: su nivel de acceso no se puede cambiar.`,
      );
      return;
    }

    // ---
    // Group command configuration
    // ---

    // Toggling alone keeps the access level set earlier.
    const previous = target.commandOverrides?.[args.command];
    await this.groupService.setCommandOverride(
      target.whatsappId,
      args.command,
      {
        enabled: args.action === "enable",
        requiresAdmin: args.requiresAdmin ?? previous?.requiresAdmin,
      },
    );

    const requiresAdmin = args.requiresAdmin ?? previous?.requiresAdmin;
    const access =
      requiresAdmin === true
        ? " · solo admins"
        : requiresAdmin === false
          ? " · público"
          : "";
    await sendMessageToGroup(
      chatJid,
      `${args.action === "enable" ? "✅" : "🚫"} ${args.command}${access} en *${target.name}*.`,
    );
  }
}
