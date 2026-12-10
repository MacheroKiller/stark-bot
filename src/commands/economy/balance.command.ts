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
  "`/balance top` — los 3 más ricos",
  "",
  "Más ayuda: `/help player`",
].join("\n");

const TOP_TROPHIES = ["🥇", "🥈", "🥉"] as const;

export class BalanceCommand implements CommandHandler {
  command = Commands.BALANCE;
  description = "Show your wallet balance or the group's top 3";

  private readonly walletService = new WalletService();

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/).slice(1).map((p) => p.toLowerCase());

    if (parts.length === 0) {
      await this.handleOwnBalance(groupSender, userSender);
      return;
    }

    if (parts.length === 1 && parts[0] === "top") {
      await this.handleTop(groupSender);
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }

  private async handleOwnBalance(
    groupJid: string,
    userJid: string,
  ): Promise<void> {
    const wallet = await this.walletService.findOrCreate(groupJid, userJid);
    await sendMessageToGroup(
      groupJid,
      `💰 @${removeLidSuffix(userJid)} · balance: *${formatCopCurrency(wallet.balance)}*`,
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
