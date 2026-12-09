import type { proto } from "baileys";
import {
  applyGainMultiplier,
  drugBuffs,
} from "../../core/player/drug-buffs";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const PAYDAY_AMOUNT = 200;

export class PaydayCommand implements CommandHandler {
  command = Commands.PAYDAY;
  description = "Claim 200 cash once per day";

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
        "This command only works inside a group.\n💵 `/payday` — claim 200 once per day",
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
        ? `💵 @${removeLidSuffix(userSender)} claimed *${amount}* payday (x2 Perico). Balance: *${wallet.balance}*`
        : `💵 @${removeLidSuffix(userSender)} claimed *${amount}* payday. Balance: *${wallet.balance}*`,
      [userSender],
    );
  }
}
