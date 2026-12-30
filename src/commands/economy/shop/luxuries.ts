import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import {
  canBuyLuxury,
  formatLuxuryPrice,
  getLuxuriesByCategory,
  getLuxuryByCategoryIndex,
  luxurySellPrice,
  ownsLuxury,
  type Luxury,
} from "../../../core/player/luxuries.catalog";
import {
  buildShopLuxuryCategoryMenu,
  buildShopLuxuryMenu,
} from "../../../core/player/shop.menu";
import { sendMessageToGroup } from "../../../core/whatsapp/send-message";
import type { ShopServices } from "./shop-services";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import { parseIndex } from "./parse";

export async function showLuxuryMenu(
  { players }: Pick<ShopServices, "players">,
  luxuries: readonly Luxury[],
  groupJid: string,
  userJid: string,
): Promise<void> {
  const player = await players.findOrCreatePlayer(groupJid, userJid);
  await sendMessageToGroup(
    groupJid,
    buildShopLuxuryMenu(luxuries, player.ownedLuxuryIds ?? []),
  );
}

export async function showLuxuryCategory(
  { players }: Pick<ShopServices, "players">,
  luxuries: readonly Luxury[],
  groupJid: string,
  userJid: string,
  category: string,
): Promise<void> {
  const items = getLuxuriesByCategory(category, luxuries);
  const player = await players.findOrCreatePlayer(groupJid, userJid);
  const owned = player.ownedLuxuryIds ?? [];

  if (items.length === 0) {
    await sendMessageToGroup(
      groupJid,
      `No hay lujos en *${category}*.\n\n` +
        buildShopLuxuryMenu(luxuries, owned),
    );
    return;
  }

  await sendMessageToGroup(
    groupJid,
    buildShopLuxuryCategoryMenu(category, luxuries, owned),
  );
}

export async function handleBuyLuxury(
  walletService: WalletService,
  { players, inventory }: Pick<ShopServices, "players" | "inventory">,
  luxuries: readonly Luxury[],
  groupJid: string,
  userJid: string,
  rawCategory: string | undefined,
  rawIndex: string | undefined,
): Promise<void> {
  const index = parseIndex(rawIndex);
  const luxury =
    rawCategory && index
      ? getLuxuryByCategoryIndex(rawCategory, index, luxuries)
      : undefined;

  if (!luxury || !rawCategory) {
    await sendMessageToGroup(
      groupJid,
      "Uso: `/shop buy luxury <category> <n>`\nEjemplo: `/shop buy luxury moto 1`",
    );
    return;
  }

  const player = await players.findOrCreatePlayer(groupJid, userJid);
  if (!canBuyLuxury(player.ownedLuxuryIds, luxury.id)) {
    await sendMessageToGroup(
      groupJid,
      `🔒 @${removeLidSuffix(userJid)} ya tiene *${luxury.name}*. Solo puedes tener uno.`,
      [userJid],
    );
    return;
  }

  const debited = await walletService.debit(groupJid, userJid, luxury.price);

  if (!debited) {
    await sendMessageToGroup(
      groupJid,
      `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${luxury.name}* (*${formatLuxuryPrice(luxury.price)}*).`,
      [userJid],
    );
    return;
  }

  const added = await inventory.addLuxury(groupJid, userJid, luxury.id);
  if (!added) {
    await walletService.credit(groupJid, userJid, luxury.price);
    await sendMessageToGroup(
      groupJid,
      `🔒 @${removeLidSuffix(userJid)} ya tiene *${luxury.name}*. Solo puedes tener uno.`,
      [userJid],
    );
    return;
  }

  const sell = luxurySellPrice(luxury.price);
  await sendMessageToGroup(
    groupJid,
    [
      `💎 @${removeLidSuffix(userJid)} compró *${luxury.name}*`,
      `💰 Precio: *${formatLuxuryPrice(luxury.price)}*`,
      `🔒 Protegido: no se roba. Vender: \`/shop sell luxury ${rawCategory} ${index}\` (*${formatLuxuryPrice(sell)}*)`,
      `Balance: *${formatCopCurrency(debited.balance)}*`,
    ].join("\n"),
    [userJid],
  );
}

export async function handleSellLuxury(
  walletService: WalletService,
  { players, inventory }: Pick<ShopServices, "players" | "inventory">,
  luxuries: readonly Luxury[],
  groupJid: string,
  userJid: string,
  rawCategory: string | undefined,
  rawIndex: string | undefined,
): Promise<void> {
  const index = parseIndex(rawIndex);
  const luxury =
    rawCategory && index
      ? getLuxuryByCategoryIndex(rawCategory, index, luxuries)
      : undefined;

  if (!luxury || !rawCategory) {
    await sendMessageToGroup(
      groupJid,
      "Uso: `/shop sell luxury <category> <n>`\nEjemplo: `/shop sell luxury moto 1`",
    );
    return;
  }

  const player = await players.findOrCreatePlayer(groupJid, userJid);
  if (!ownsLuxury(player.ownedLuxuryIds, luxury.id)) {
    await sendMessageToGroup(
      groupJid,
      `💎 @${removeLidSuffix(userJid)} no tiene *${luxury.name}* para vender.`,
      [userJid],
    );
    return;
  }

  const removed = await inventory.removeLuxury(groupJid, userJid, luxury.id);
  if (!removed) {
    await sendMessageToGroup(
      groupJid,
      `💎 @${removeLidSuffix(userJid)} no tiene *${luxury.name}* para vender.`,
      [userJid],
    );
    return;
  }

  const payout = luxurySellPrice(luxury.price);
  const credited =
    payout > 0 ? await walletService.credit(groupJid, userJid, payout) : null;

  await sendMessageToGroup(
    groupJid,
    [
      `💎 @${removeLidSuffix(userJid)} vendió *${luxury.name}*`,
      `💰 Recuperas *${formatLuxuryPrice(payout)}* (90%)`,
      credited
        ? `Balance: *${formatCopCurrency(credited.balance)}*`
        : `Balance sin cambio.`,
    ].join("\n"),
    [userJid],
  );
}
