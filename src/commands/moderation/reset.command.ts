import { groupCommandButton } from "../../core/whatsapp/buttons";
import { sendButtons } from "../../core/whatsapp/send-buttons";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import {
  clearPendingConfirmation,
  getPendingConfirmation,
  setPendingConfirmation,
} from "../../shared/utils/pendingConfirmationStore/pendingConfirmationStore";
import { removeLidSuffix } from "../../shared/utils/jid/jid";

const RESET_CONFIRM_TTL_MS = 2 * 60 * 1000;

interface PendingReset {
  initiatedBy: string;
}

export class ResetCommand implements CommandHandler {
  command = Commands.RESET;
  description = "Resets the message counter for every user in the group.";
  requiresAdmin = true;
  locked = true;

  private readonly userService = new UserService();
  private readonly groupService = new GroupService();

  async execute(
    message: string,
    groupJid: string,
    userSender: string,
  ): Promise<void> {
    const [, subcommand] = message.trim().split(/\s+/);

    const group = await this.groupService.findByWhatsappId(groupJid);

    if (subcommand === "confirm") {
      await this.executeConfirm(groupJid, userSender);
      return;
    }

    if (subcommand === "cancel") {
      await this.executeCancel(groupJid, userSender);
      return;
    }

    const pending: PendingReset = { initiatedBy: userSender };
    setPendingConfirmation(`reset:${groupJid}`, pending, RESET_CONFIRM_TTL_MS);

    // Sent to the admin's DM; the buttons run in the group (gcmd:).
    await sendButtons(userSender, {
      body: `⚠️ Esto reinicia el contador de mensajes de todos en *${group?.name}*.\nTenés 2 minutos para confirmar (o \`/reset confirm\` en el grupo).`,
      buttons: [
        groupCommandButton("✅ Confirmar", groupJid, "/reset confirm"),
        groupCommandButton("❌ Cancelar", groupJid, "/reset cancel"),
      ],
    });
  }

  private async executeCancel(
    groupJid: string,
    userSender: string,
  ): Promise<void> {
    const pending = getPendingConfirmation<PendingReset>(`reset:${groupJid}`);
    if (!pending) {
      await sendMessageToGroup(userSender, "No hay un reset pendiente.");
      return;
    }
    clearPendingConfirmation(`reset:${groupJid}`);
    await sendMessageToGroup(userSender, "↩️ Reset cancelado.");
  }

  private async executeConfirm(
    groupJid: string,
    userSender: string,
  ): Promise<void> {
    const pending = getPendingConfirmation<PendingReset>(`reset:${groupJid}`);

    if (!pending) {
      await sendMessageToGroup(
        userSender,
        "There's no pending reset to confirm. Run /reset first.",
      );
      return;
    }

    clearPendingConfirmation(`reset:${groupJid}`);

    await this.userService.resetTotalMessagesSent(groupJid);
    await this.groupService.setLastResetAt(groupJid);

    const isSameAdmin = pending.initiatedBy === userSender;
    const confirmedByNote = isSameAdmin
      ? ""
      : ` (confirmed by @${removeLidSuffix(userSender)})`;

    await sendMessageToGroup(
      userSender,
      `Message counters reset for ${groupJid}.${confirmedByNote}`,
      isSameAdmin ? [] : [userSender],
    );

    if (!isSameAdmin) {
      await sendMessageToGroup(
        pending.initiatedBy,
        `@${removeLidSuffix(userSender)} confirmed and executed the reset you started for ${groupJid}.`,
        [userSender],
      );
    }
  }
}
