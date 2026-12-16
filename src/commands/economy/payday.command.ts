import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import {
  applyGainMultiplier,
  drugBuffs,
} from "../../core/player/drug-buffs";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const PAYDAY_AMOUNT = 500;

export class PaydayCommand implements CommandHandler {
  command = Commands.PAYDAY;
  description = "Claim 500 cash once per day";
  requiresCasino = true;

  private readonly walletService = new WalletService();

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        `Este comando solo funciona en un grupo.\n\`/payday\` — cobrar ${formatCopCurrency(500)} una vez al día`,
      );
      return;
    }

    const perico = drugBuffs.has(groupSender, userSender, "gain_x2");
    const amount = applyGainMultiplier(PAYDAY_AMOUNT, perico);

    const wallet = await this.walletService.claimPayday(
      groupSender,
      userSender,
      amount,
    );

    if (!wallet) {
      await sendMessageToGroup(
        groupSender,
        `⏳ @${removeLidSuffix(userSender)} already claimed payday today. Come back tomorrow.`,
        [userSender],
      );
      return;
    }

    await sendMessageToGroup(
      groupSender,
      perico
        ? `💵 @${removeLidSuffix(userSender)} claimed *${formatCopCurrency(amount)}* payday (+50% Perico). Balance: *${formatCopCurrency(wallet.balance)}*`
        : `💵 @${removeLidSuffix(userSender)} claimed *${formatCopCurrency(amount)}* payday. Balance: *${formatCopCurrency(wallet.balance)}*`,
      [userSender],
    );
  }
}
