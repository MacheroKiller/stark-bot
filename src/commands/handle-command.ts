import { Service } from "../framework/container";
import type { proto } from "baileys";
import { extractSenderJid } from "../shared/utils/jid/jid";
import logger from "../shared/utils/logger/logger";
import { handlers } from "./command.registry";
import { sendMessageToGroup } from "../core/whatsapp/send-message";
import { UserService } from "../database/services/UserService/user.service";
import { isOwner } from "../shared/utils/owner/owner";
import { GroupService } from "../database/services/GroupService/group.service";
import { Commands } from "./commands.enum";
import { GlobalCommandConfigService } from "../database/services/GlobalCommandConfigService/globalCommandConfig.service";

const GLOBAL_DISABLE_EXEMPT: string[] = [
  Commands.APPROVE,
  Commands.REJECT,
  Commands.GROUPCONFIG,
  Commands.GLOBALDISABLE,
  Commands.GLOBALENABLE,
  Commands.CASINO,
  Commands.PAY,
  Commands.GIVE,
  Commands.IA,
  Commands.INVOKE,
  Commands.ENABLE,
  Commands.DISABLE,
];

/** The bot's master switch can never be turned off per group. */
const GROUP_OVERRIDE_EXEMPT: string[] = [Commands.ENABLE, Commands.DISABLE];

/** Fishing shop stays usable without /casino enable (fish is for all users). */
function isFishingShopMessage(command: string, message: string): boolean {
  if (command !== Commands.SHOP) return false;
  const args = message.trim().slice(Commands.SHOP.length).trim().toLowerCase();
  if (!args) return false;
  return (
    args === "fish" ||
    args.startsWith("fish ") ||
    args.startsWith("buy fish") ||
    args.startsWith("sell fish")
  );
}

export interface ContextMessageDTO {
  senderJid: string;
  groupJid: string;
}

@Service(UserService, GroupService, GlobalCommandConfigService)
export class HandleCommand {
  constructor(
    private readonly userService: UserService = new UserService(),
    private readonly groupService: GroupService = new GroupService(),
    private readonly globalCommandConfigService: GlobalCommandConfigService = new GlobalCommandConfigService(),
  ) {}
  private readonly handlerMap = new Map(handlers.map((h) => [h.command, h]));

  async handle(
    message: string,
    context: ContextMessageDTO,
    msgObj: proto.IWebMessageInfo,
  ) {
    const command = this.extractCommand(message);
    if (!command) return;

    const handler = this.findHandler(command);
    if (!handler) return;

    if (!GLOBAL_DISABLE_EXEMPT.includes(handler.command)) {
      const globalConfig = await this.globalCommandConfigService.findByCommand(
        handler.command,
      );
      if (globalConfig && !globalConfig.enabled) return;
    }

    if (handler.requiresOwner) {
      if (!isOwner(context.senderJid)) return;
      if (handler.requiresCasino) {
        const group = await this.groupService.findByWhatsappId(
          context.groupJid,
        );
        if (!this.groupService.isCasinoEnabled(group)) return;
      }
      await handler.execute(
        message,
        context.groupJid,
        context.senderJid,
        msgObj,
      );
      return;
    }

    const group = await this.groupService.findByWhatsappId(context.groupJid);

    // Casino economy / games: ignore silently while /casino enable is off.
    // Exception: /shop fish* (rods/anvil/sell) so fishing works for all users.
    if (
      handler.requiresCasino &&
      !this.groupService.isCasinoEnabled(group) &&
      !isFishingShopMessage(handler.command, message)
    ) {
      return;
    }

    const override = group?.commandOverrides?.[handler.command];

    if (
      override &&
      !override.enabled &&
      !GROUP_OVERRIDE_EXEMPT.includes(handler.command)
    )
      return;

    const requiresAdmin = handler.locked
      ? (handler.requiresAdmin ?? false)
      : (override?.requiresAdmin ?? handler.requiresAdmin ?? false);

    if (requiresAdmin) {
      const user = await this.userService.findUser(
        context.groupJid,
        context.senderJid,
      );
      // Owners can always run admin commands even if not flagged isAdmin in DB.
      if (!user?.isAdmin && !isOwner(context.senderJid)) {
        await sendMessageToGroup(
          context.groupJid,
          "Este comando es solo para administradores.",
        );
        return;
      }
    }

    await handler.execute(message, context.groupJid, context.senderJid, msgObj);
  }
  private extractCommand(message: string): string | null {
    const [commandRaw] = message.trim().split(/\s+/);

    return commandRaw?.toLowerCase() ?? null;
  }

  private findHandler(command: string) {
    return this.handlerMap.get(command);
  }

  getContext(msgObj: proto.IWebMessageInfo): ContextMessageDTO | null {
    const groupJid = msgObj?.key?.remoteJid;
    const senderJid = extractSenderJid(msgObj);

    if (!senderJid) {
      logger.error("No se pudo obtener el número del remitente.");
      return null;
    }

    if (!groupJid) {
      logger.error("No se pudo obtener el número del grupo.");
      return null;
    }

    return { senderJid, groupJid };
  }
}
