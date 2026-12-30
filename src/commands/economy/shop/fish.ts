import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import {
  ANVIL_PRICE,
  formatAnvilPrice,
  formatLootSellPrice,
  formatRodPrice,
  getLootById,
  getRodByIndex,
} from "../../../core/games/fishing";
import { buildShopFishMenu } from "../../../core/player/shop.menu";
import { sendMessageToGroup } from "../../../core/whatsapp/send-message";
import type { ShopServices } from "./shop-services";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import { parseIndex } from "./parse";

export async function showFishMenu(
  { players }: Pick<ShopServices, "players">,
  groupJid: string,
  userJid: string,
): Promise<void> {
  const player = await players.findOrCreatePlayer(groupJid, userJid);
  await sendMessageToGroup(
    groupJid,
    buildShopFishMenu(player.inventory.fish ?? []),
  );
}

export async function handleBuyFishRod(
  walletService: WalletService,
  { fishing }: Pick<ShopServices, "fishing">,
  groupJid: string,
  userJid: string,
  rawIndex: string | undefined,
): Promise<void> {
  const index = parseIndex(rawIndex);
  const rod = index ? getRodByIndex(index) : undefined;

  if (!rod) {
    await sendMessageToGroup(
      groupJid,
      "Uso: `/shop buy fish rod <1-6>`\nEjemplo: `/shop buy fish rod 1`",
    );
    return;
  }

  const debited = await walletService.debit(groupJid, userJid, rod.price);
  if (!debited) {
    await sendMessageToGroup(
      groupJid,
      `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${rod.name}* (*${formatRodPrice(rod.price)}*).`,
      [userJid],
    );
    return;
  }

  await fishing.setFishingRod(groupJid, userJid, {
    id: rod.id,
    name: rod.name,
  });

  await sendMessageToGroup(
    groupJid,
    [
      `🎣 @${removeLidSuffix(userJid)} compró *${rod.name}*`,
      `💰 Precio: *${formatRodPrice(rod.price)}*`,
      `_Los encantamientos de la caña anterior se reinician._`,
      `Pescar: \`/fish\` · Balance: *${formatCopCurrency(debited.balance)}*`,
    ].join("\n"),
    [userJid],
  );
}

export async function handleBuyFishAnvil(
  walletService: WalletService,
  { players, fishing }: Pick<ShopServices, "players" | "fishing">,
  groupJid: string,
  userJid: string,
): Promise<void> {
  const player = await players.findOrCreatePlayer(groupJid, userJid);
  if (player.hasAnvil) {
    await sendMessageToGroup(
      groupJid,
      `🔨 @${removeLidSuffix(userJid)} ya tiene un yunque. Usa \`/anvil\`.`,
      [userJid],
    );
    return;
  }

  const debited = await walletService.debit(groupJid, userJid, ANVIL_PRICE);
  if (!debited) {
    await sendMessageToGroup(
      groupJid,
      `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para el yunque (*${formatAnvilPrice(ANVIL_PRICE)}*).`,
      [userJid],
    );
    return;
  }

  await fishing.setHasAnvil(groupJid, userJid);

  await sendMessageToGroup(
    groupJid,
    [
      `🔨 @${removeLidSuffix(userJid)} compró un *yunque*`,
      `💰 Precio: *${formatAnvilPrice(ANVIL_PRICE)}*`,
      `Encantar caña: \`/anvil\` · Balance: *${formatCopCurrency(debited.balance)}*`,
    ].join("\n"),
    [userJid],
  );
}

export async function handleSellFishStack(
  walletService: WalletService,
  { players, fishing }: Pick<ShopServices, "players" | "fishing">,
  groupJid: string,
  userJid: string,
  rawIndex: string | undefined,
): Promise<void> {
  const index = parseIndex(rawIndex);
  const player = await players.findOrCreatePlayer(groupJid, userJid);
  const stacks = player.inventory.fish ?? [];
  const stack = index ? stacks[index - 1] : undefined;

  if (!stack) {
    await sendMessageToGroup(
      groupJid,
      "Uso: `/shop sell fish <n>` o `/shop sell fish all`\nMirá tu botín en `/shop fish`.",
    );
    return;
  }

  const loot = getLootById(stack.id);
  const unit = loot?.sellPrice ?? 0;
  const payout = unit * stack.qty;
  const name = loot?.name ?? stack.id;

  const removed = await fishing.removeFishLoot(
    groupJid,
    userJid,
    stack.id,
    stack.qty,
  );
  if (!removed) {
    await sendMessageToGroup(
      groupJid,
      `🎣 @${removeLidSuffix(userJid)} no pudo vender ese botín.`,
      [userJid],
    );
    return;
  }

  const credited =
    payout > 0 ? await walletService.credit(groupJid, userJid, payout) : null;

  await sendMessageToGroup(
    groupJid,
    [
      `🎣 @${removeLidSuffix(userJid)} vendió *${name}* ×${stack.qty}`,
      `💰 *${formatLootSellPrice(payout)}*`,
      credited
        ? `Balance: *${formatCopCurrency(credited.balance)}*`
        : `Balance sin cambio.`,
    ].join("\n"),
    [userJid],
  );
}

export async function handleSellFishAll(
  walletService: WalletService,
  { fishing }: Pick<ShopServices, "fishing">,
  groupJid: string,
  userJid: string,
): Promise<void> {
  const { removed } = await fishing.clearFishLoot(groupJid, userJid);
  if (removed.length === 0) {
    await sendMessageToGroup(
      groupJid,
      `🎣 @${removeLidSuffix(userJid)} no tiene botín para vender.`,
      [userJid],
    );
    return;
  }

  let payout = 0;
  for (const stack of removed) {
    const loot = getLootById(stack.id);
    payout += (loot?.sellPrice ?? 0) * stack.qty;
  }

  const credited =
    payout > 0 ? await walletService.credit(groupJid, userJid, payout) : null;

  await sendMessageToGroup(
    groupJid,
    [
      `🎣 @${removeLidSuffix(userJid)} vendió todo el botín`,
      `💰 *${formatLootSellPrice(payout)}*`,
      credited
        ? `Balance: *${formatCopCurrency(credited.balance)}*`
        : `Balance sin cambio.`,
    ].join("\n"),
    [userJid],
  );
}
