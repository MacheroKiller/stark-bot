import {
  buildDeniedHelpSection,
  buildHelpIndex,
  buildHelpSection,
  buildHelpTopic,
  buildUnknownHelpSection,
  helpIndexButtons,
  canViewHelpSection,
  collectCommandVisibility,
  resolveHelpSection,
  resolveHelpTopic,
  type HelpViewer,
} from "../../core/menus/help.menu";
import { sendButtons as defaultSendButtons } from "../../core/whatsapp/send-buttons";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { GlobalCommandConfigService } from "../../database/services/GlobalCommandConfigService/globalCommandConfig.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { isOwner } from "../../shared/utils/owner/owner";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

export class HelpCommand implements CommandHandler {
  command = Commands.HELP;
  description = "Muestra el índice de ayuda y las secciones del bot.";
  requiresAdmin = false;

  constructor(
    private readonly groupService: GroupService = new GroupService(),
    private readonly globalCommandConfigService: GlobalCommandConfigService = new GlobalCommandConfigService(),
    private readonly userService: UserService = new UserService(),
    private readonly sendButtons: typeof defaultSendButtons = defaultSendButtons,
    private readonly commandHandlers?: readonly CommandHandler[],
  ) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
  ): Promise<void> {
    const requesterIsOwner = isOwner(userSender);
    const group = await this.groupService.findByWhatsappId(groupSender);
    const requesterUser = group
      ? await this.userService.findUser(groupSender, userSender)
      : null;
    const requesterIsAdmin = requesterUser?.isAdmin ?? false;

    const globalConfigs = await this.globalCommandConfigService.findAll();
    const handlers =
      this.commandHandlers ?? (await import("../command.registry")).handlers;
    const { hiddenCommands, commandStatus } = collectCommandVisibility({
      isOwner: requesterIsOwner,
      group,
      globalConfigs,
      handlers,
    });

    const viewer: HelpViewer = {
      isAdmin: requesterIsAdmin,
      isOwner: requesterIsOwner,
      casinoEnabled: group?.casinoEnabled === true,
      hiddenCommands,
      commandStatus,
    };

    const sectionArg = message.trim().split(/\s+/)[1]?.toLowerCase();

    if (!sectionArg) {
      const index = buildHelpIndex(viewer);
      // One button per section; plain index if the buttons can't be sent.
      const sent = await this.sendButtons(groupSender, {
        body: index,
        buttons: helpIndexButtons(viewer),
        fallback: false,
      });
      if (!sent) await sendMessageToGroup(groupSender, index);
      return;
    }

    const sectionId = resolveHelpSection(sectionArg);
    if (!sectionId) {
      const topicId = resolveHelpTopic(sectionArg);
      const topic = topicId ? buildHelpTopic(topicId, viewer) : null;
      if (topic) {
        await sendMessageToGroup(groupSender, topic);
        return;
      }
      await sendMessageToGroup(groupSender, buildUnknownHelpSection(viewer));
      return;
    }

    if (!canViewHelpSection(sectionId, viewer)) {
      await sendMessageToGroup(
        groupSender,
        buildDeniedHelpSection(sectionId, viewer),
      );
      return;
    }

    await sendMessageToGroup(groupSender, buildHelpSection(sectionId, viewer));
  }
}
