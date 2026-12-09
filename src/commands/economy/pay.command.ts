import type { proto } from "baileys";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "💰 *Usage:*",
  "• `/pay @user <amount>`",
  "• `/pay me <amount>`",
].join("\n");

export class PayCommand implements CommandHandler {
  command = Commands.PAY;
  description = "Owner only: credit a user's group wallet (or yourself with /pay me)";
  requiresOwner = true;
  locked = true;

  private readonly walletService = new WalletService();

  async execute(
    message: string,
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupJid)) {
      await sendMessageToGroup(
        groupJid,
        "This command only works inside a group.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/);
    const rawAmount = parts[parts.length - 1] ?? "";
    const targetToken = parts[1]?.toLowerCase();

    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    const targetJid =
      targetToken === "me" ? userSender : mentionedJid;

    if (!targetJid || !/^\d+$/.test(rawAmount)) {
      await sendMessageToGroup(groupJid, USAGE);
      return;
    }

    const amount = Number(rawAmount);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      await sendMessageToGroup(
        groupJid,
        "Amount must be a whole number greater than 0.",
      );
      return;
    }

    const wallet = await this.walletService.credit(
      groupJid,
      targetJid,
      amount,
    );

    await sendMessageToGroup(
      groupJid,
      `💰 Paid @${removeLidSuffix(targetJid)} *${amount}*. New balance: *${wallet.balance}*.`,
      [targetJid],
    );
  }
}
