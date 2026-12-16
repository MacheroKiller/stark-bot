import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Saldo*",
  "",
  "`/balance` — tu saldo",
  "`/balance @user` — saldo de otro jugador",
  "`/balance top` — los 3 más ricos",
  "",
  "Más ayuda: `/help player`",
].join("\n");

const TOP_TROPHIES = ["🥇", "🥈", "🥉"] as const;

export class BalanceCommand implements CommandHandler {
  command = Commands.BALANCE;
  description = "Show a wallet balance or the group's top 3";
  requiresCasino = true;

  private readonly walletService = new WalletService();

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/).slice(1).map((p) => p.toLowerCase());
    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (parts.length === 0) {
      await this.handleBalance(groupSender, userSender);
      return;
    }

    if (parts.length === 1 && parts[0] === "top") {
      await this.handleTop(groupSender);
      return;
    }

    const asksOther =
      Boolean(mentionedJid) &&
      (parts[0] === "user" || parts[0]?.startsWith("@"));

    if (asksOther && mentionedJid) {
      await this.handleBalance(groupSender, mentionedJid);
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }

  private async handleBalance(
    groupJid: string,
    userJid: string,
  ): Promise<void> {
    const wallet = await this.walletService.findWallet(groupJid, userJid);
    const balance = wallet?.balance ?? 0;
    await sendMessageToGroup(
      groupJid,
      `💰 @${removeLidSuffix(userJid)} · balance: *${formatCopCurrency(balance)}*`,
      [userJid],
    );
  }

  private async handleTop(groupJid: string): Promise<void> {
    const top = await this.walletService.findTopByBalance(groupJid, 3);

    if (top.length === 0) {
      await sendMessageToGroup(
        groupJid,
        "🏆 *Balance top*\nNo wallets in this group yet.",
      );
      return;
    }

    const lines = top.map((wallet, index) => {
      const trophy = TOP_TROPHIES[index] ?? "";
      return `${trophy} @${removeLidSuffix(wallet.whatsappId)} · *${formatCopCurrency(wallet.balance)}*`;
    });

    await sendMessageToGroup(
      groupJid,
      ["🏆 *Balance top*", ...lines].join("\n"),
      top.map((wallet) => wallet.whatsappId),
    );
  }
}
