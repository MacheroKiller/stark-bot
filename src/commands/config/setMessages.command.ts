import type { proto } from "baileys";
import { announceMessageLeaderChange } from "../../core/player/message-rank-leader";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const MAX_MESSAGE_COUNT = 1_000_000;

export class SetMessagesCommand implements CommandHandler {
  command = Commands.SETMESSAGES;
  description = "Manually sets a user's message counter (ADMIN)";
  requiresAdmin = true;
  locked = true;

  private readonly userService = new UserService();

  async execute(
    message: string,
    groupJid: string,
    _userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const parts = message.trim().split(/\s+/);
    const rawValue = parts[parts.length - 1] ?? "";

    const usage = "Usage: /setmessages @user <whole number>";

    // Digits only: rejects decimals (5.5 / 5,5), negatives, exponents (1e3),
    // hex (0x10), "Infinity" and any other non-numeric text.
    if (!mentionedJid || !/^\d+$/.test(rawValue)) {
      await sendMessageToGroup(groupJid, usage);
      return;
    }

    const value = Number(rawValue);

    if (!Number.isSafeInteger(value) || value > MAX_MESSAGE_COUNT) {
      await sendMessageToGroup(
        groupJid,
        `The value must be a whole number between 0 and ${MAX_MESSAGE_COUNT}.`,
      );
      return;
    }

    await this.userService.setTotalMessagesSent(groupJid, mentionedJid, value);
    await announceMessageLeaderChange(groupJid);
    await sendMessageToGroup(
      groupJid,
      `Set @${removeLidSuffix(mentionedJid)}'s message count to ${value}.`,
      [mentionedJid],
    );
  }
}
