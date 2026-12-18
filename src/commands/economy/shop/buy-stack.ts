import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import { sendMessageToGroup } from "../../../core/whatsapp/send-message";
import type { UserService } from "../../../database/services/UserService/user.service";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import { parseIndex } from "./parse";

export type ShopStackItem = {
  id: string;
  name: string;
  price: number;
};

type BuyStackOptions = {
  walletService: WalletService;
  userService: UserService;
  groupJid: string;
  userJid: string;
  rawIndex: string | undefined;
  resolve: (index: number) => ShopStackItem | undefined;
  usage: string;
  emoji: string;
  formatPrice: (price: number) => string;
  useHint: (index: number) => string;
  addToBag: (
    groupJid: string,
    userJid: string,
    itemId: string,
  ) => Promise<unknown>;
};

/** Debit wallet, grant one stacked item, and reply. */
export async function buyStack(opts: BuyStackOptions): Promise<void> {
  const index = parseIndex(opts.rawIndex);
  const item = index ? opts.resolve(index) : undefined;

  if (!item || !index) {
    await sendMessageToGroup(opts.groupJid, opts.usage);
    return;
  }

  const debited = await opts.walletService.debit(
    opts.groupJid,
    opts.userJid,
    item.price,
  );

  if (!debited) {
    await sendMessageToGroup(
      opts.groupJid,
      `💸 @${removeLidSuffix(opts.userJid)} no tiene suficiente balance para *${item.name}* (*${opts.formatPrice(item.price)}*).`,
      [opts.userJid],
    );
    return;
  }

  await opts.addToBag(opts.groupJid, opts.userJid, item.id);

  await sendMessageToGroup(
    opts.groupJid,
    [
      `${opts.emoji} @${removeLidSuffix(opts.userJid)} compró *${item.name}*`,
      `💰 Precio: *${opts.formatPrice(item.price)}*`,
      opts.useHint(index),
      `Balance: *${formatCopCurrency(debited.balance)}*`,
    ].join("\n"),
    [opts.userJid],
  );
}
