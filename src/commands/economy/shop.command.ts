import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import {
  canBuyLuxury,
  formatLuxuryPrice,
  getLuxuriesByCategory,
  getLuxuryByCategoryIndex,
  LUXURIES,
  luxurySellPrice,
  ownsLuxury,
  type Luxury,
} from "../../core/player/luxuries.catalog";
import {
  ANVIL_PRICE,
  formatAnvilPrice,
  formatLootSellPrice,
  formatRodPrice,
  getLootById,
  getRodByIndex,
} from "../../core/games/fishing";
import {
  buildShopDrinkMenu,
  buildShopDrugMenu,
  buildShopFishMenu,
  buildShopLuxuryCategoryMenu,
  buildShopLuxuryMenu,
  buildShopMenu,
  buildShopSwordTierList,
  buildShopSwordTiersMenu,
} from "../../core/player/shop.menu";
import {
  formatDrugPrice,
  getDrugByIndex,
} from "../../core/player/drugs.catalog";
import {
  formatPotionPrice,
  getPotionByIndex,
} from "../../core/player/potions.catalog";
import {
  canBuyWeapon,
  formatWeaponPrice,
  getWeaponsByTier,
  ownsWeapon,
  type WeaponTier,
} from "../../core/player/weapons.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Tienda*",
  "",
  "`/shop` — menú de categorías",
  "",
  "Más ayuda: `/help shop`",
].join("\n");

function parseSwordTier(raw: string | undefined): WeaponTier | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 10) return null;
  return n as WeaponTier;
}

function parseIndex(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return null;
  return n;
}

export class ShopCommand implements CommandHandler {
  command = Commands.SHOP;
  description = "Tienda: /shop · bebidas, drogas, espadas, lujos y pesca";
  requiresCasino = true;

  constructor(
    private readonly walletService: WalletService = new WalletService(),
    private readonly userService: UserService = new UserService(),
    private readonly luxuries: readonly Luxury[] = LUXURIES,
  ) {}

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

    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());

    if (parts.length === 0) {
      await sendMessageToGroup(groupSender, buildShopMenu());
      return;
    }

    if (parts.length === 1 && (parts[0] === "drink" || parts[0] === "drinks")) {
      await sendMessageToGroup(groupSender, buildShopDrinkMenu());
      return;
    }

    if (parts.length === 1 && (parts[0] === "drug" || parts[0] === "drugs")) {
      await sendMessageToGroup(groupSender, buildShopDrugMenu());
      return;
    }

    if (
      parts.length === 3 &&
      parts[0] === "buy" &&
      (parts[1] === "drink" || parts[1] === "drinks")
    ) {
      await this.handleBuyDrink(groupSender, userSender, parts[2]);
      return;
    }

    if (
      parts.length === 3 &&
      parts[0] === "buy" &&
      (parts[1] === "drug" || parts[1] === "drugs")
    ) {
      await this.handleBuyDrug(groupSender, userSender, parts[2]);
      return;
    }

    if (
      parts.length === 4 &&
      parts[0] === "buy" &&
      (parts[1] === "luxury" || parts[1] === "lujos" || parts[1] === "lujo")
    ) {
      await this.handleBuyLuxury(
        groupSender,
        userSender,
        parts[2],
        parts[3],
      );
      return;
    }

    if (
      parts.length === 4 &&
      parts[0] === "sell" &&
      (parts[1] === "luxury" || parts[1] === "lujos" || parts[1] === "lujo")
    ) {
      await this.handleSellLuxury(
        groupSender,
        userSender,
        parts[2],
        parts[3],
      );
      return;
    }

    if (parts[0] === "luxury" || parts[0] === "lujos" || parts[0] === "lujo") {
      if (parts.length === 1) {
        await this.showLuxuryMenu(groupSender, userSender);
        return;
      }

      if (parts.length === 2) {
        await this.showLuxuryCategory(groupSender, userSender, parts[1]!);
        return;
      }
    }

    if (
      parts.length === 4 &&
      parts[0] === "buy" &&
      (parts[1] === "sword" || parts[1] === "swords")
    ) {
      await this.handleBuySword(groupSender, userSender, parts[2], parts[3]);
      return;
    }

    if (parts[0] === "sword" || parts[0] === "swords") {
      if (parts.length === 1) {
        await sendMessageToGroup(groupSender, buildShopSwordTiersMenu());
        return;
      }

      if (parts.length === 2) {
        const tier = parseSwordTier(parts[1]);
        if (!tier) {
          await sendMessageToGroup(
            groupSender,
            "Nivel inválido. Usa `/shop sword <1-10>`.\n\n" +
              buildShopSwordTiersMenu(),
          );
          return;
        }

        await sendMessageToGroup(groupSender, buildShopSwordTierList(tier));
        return;
      }
    }

    if (parts[0] === "fish" || parts[0] === "fishing") {
      if (parts.length === 1) {
        const player = await this.userService.findOrCreatePlayer(
          groupSender,
          userSender,
        );
        await sendMessageToGroup(
          groupSender,
          buildShopFishMenu(player.inventory.fish ?? []),
        );
        return;
      }
    }

    if (
      parts.length >= 3 &&
      parts[0] === "buy" &&
      (parts[1] === "fish" || parts[1] === "fishing")
    ) {
      if (parts[2] === "anvil") {
        await this.handleBuyFishAnvil(groupSender, userSender);
        return;
      }
      if (parts[2] === "rod" || parts[2] === "rods") {
        await this.handleBuyFishRod(groupSender, userSender, parts[3]);
        return;
      }
    }

    if (
      parts.length >= 3 &&
      parts[0] === "sell" &&
      (parts[1] === "fish" || parts[1] === "fishing")
    ) {
      if (parts[2] === "all") {
        await this.handleSellFishAll(groupSender, userSender);
        return;
      }
      await this.handleSellFishStack(groupSender, userSender, parts[2]);
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }

  private async handleBuyDrink(
    groupJid: string,
    userJid: string,
    rawIndex: string | undefined,
  ): Promise<void> {
    const index = parseIndex(rawIndex);
    const potion = index ? getPotionByIndex(index) : undefined;

    if (!potion) {
      await sendMessageToGroup(
        groupJid,
        "Uso: `/shop buy drink <1-5>`\nEjemplo: `/shop buy drink 1`",
      );
      return;
    }

    const debited = await this.walletService.debit(
      groupJid,
      userJid,
      potion.price,
    );

    if (!debited) {
      await sendMessageToGroup(
        groupJid,
        `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${potion.name}* (*${formatPotionPrice(potion.price)}*).`,
        [userJid],
      );
      return;
    }

    await this.userService.addPotion(groupJid, userJid, potion.id, 1);

    await sendMessageToGroup(
      groupJid,
      [
        `🍺 @${removeLidSuffix(userJid)} compró *${potion.name}*`,
        `💰 Precio: *${formatPotionPrice(potion.price)}*`,
        `Usar: \`/drink ${index}\``,
        `Balance: *${formatCopCurrency(debited.balance)}*`,
      ].join("\n"),
      [userJid],
    );
  }

  private async handleBuyDrug(
    groupJid: string,
    userJid: string,
    rawIndex: string | undefined,
  ): Promise<void> {
    const index = parseIndex(rawIndex);
    const drug = index ? getDrugByIndex(index) : undefined;

    if (!drug) {
      await sendMessageToGroup(
        groupJid,
        "Uso: `/shop buy drug <1-4>`\nEjemplo: `/shop buy drug 4`",
      );
      return;
    }

    const debited = await this.walletService.debit(
      groupJid,
      userJid,
      drug.price,
    );

    if (!debited) {
      await sendMessageToGroup(
        groupJid,
        `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${drug.name}* (*${formatDrugPrice(drug.price)}*).`,
        [userJid],
      );
      return;
    }

    await this.userService.addDrug(groupJid, userJid, drug.id, 1);

    await sendMessageToGroup(
      groupJid,
      [
        `💊 @${removeLidSuffix(userJid)} compró *${drug.name}*`,
        `💰 Precio: *${formatDrugPrice(drug.price)}*`,
        `Usar: \`/drug ${index}\``,
        `Balance: *${formatCopCurrency(debited.balance)}*`,
      ].join("\n"),
      [userJid],
    );
  }

  private async handleBuySword(
    groupJid: string,
    userJid: string,
    rawTier: string | undefined,
    rawIndex: string | undefined,
  ): Promise<void> {
    const tier = parseSwordTier(rawTier);
    const index = parseIndex(rawIndex);

    if (!tier || !index) {
      await sendMessageToGroup(
        groupJid,
        "Uso: `/shop buy sword <tier 1-10> <n>`\nEjemplo: `/shop buy sword 1 1`",
      );
      return;
    }

    const weapons = getWeaponsByTier(tier);
    const weapon = weapons[index - 1];
    if (!weapon) {
      await sendMessageToGroup(
        groupJid,
        `Índice inválido. El nivel ${tier} tiene *${weapons.length}* armas (1–${weapons.length}).`,
      );
      return;
    }

    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    const owned = player.ownedWeaponIds ?? [];

    if (ownsWeapon(owned, weapon.id)) {
      await sendMessageToGroup(
        groupJid,
        `🛒 @${removeLidSuffix(userJid)} ya tiene *${weapon.name}*.`,
        [userJid],
      );
      return;
    }

    if (!canBuyWeapon(owned, weapon.id)) {
      await sendMessageToGroup(
        groupJid,
        [
          `🔒 @${removeLidSuffix(userJid)} todavía no puede comprar el nivel ${weapon.tier}.`,
          `Desbloquea el nivel ${weapon.tier} comprando un arma del nivel ${weapon.tier - 1}.`,
        ].join("\n"),
        [userJid],
      );
      return;
    }

    const debited = await this.walletService.debit(
      groupJid,
      userJid,
      weapon.price,
    );

    if (!debited) {
      await sendMessageToGroup(
        groupJid,
        `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${weapon.name}* (*${formatWeaponPrice(weapon.price)}*).`,
        [userJid],
      );
      return;
    }

    await this.userService.setHandWeapon(groupJid, userJid, {
      id: weapon.id,
      name: weapon.name,
    });

    await sendMessageToGroup(
      groupJid,
      [
        `🛒 @${removeLidSuffix(userJid)} compró *${weapon.name}*`,
        `💰 Precio: *${formatWeaponPrice(weapon.price)}*`,
        `✋ Ahora está en tu mano (reemplaza lo anterior).`,
        `Balance: *${formatCopCurrency(debited.balance)}*`,
      ].join("\n"),
      [userJid],
    );
  }

  private async showLuxuryMenu(
    groupJid: string,
    userJid: string,
  ): Promise<void> {
    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    await sendMessageToGroup(
      groupJid,
      buildShopLuxuryMenu(this.luxuries, player.ownedLuxuryIds ?? []),
    );
  }

  private async showLuxuryCategory(
    groupJid: string,
    userJid: string,
    category: string,
  ): Promise<void> {
    const items = getLuxuriesByCategory(category, this.luxuries);
    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    const owned = player.ownedLuxuryIds ?? [];

    if (items.length === 0) {
      await sendMessageToGroup(
        groupJid,
        `No hay lujos en *${category}*.\n\n` +
          buildShopLuxuryMenu(this.luxuries, owned),
      );
      return;
    }

    await sendMessageToGroup(
      groupJid,
      buildShopLuxuryCategoryMenu(category, this.luxuries, owned),
    );
  }

  private async handleBuyLuxury(
    groupJid: string,
    userJid: string,
    rawCategory: string | undefined,
    rawIndex: string | undefined,
  ): Promise<void> {
    const index = parseIndex(rawIndex);
    const luxury =
      rawCategory && index
        ? getLuxuryByCategoryIndex(rawCategory, index, this.luxuries)
        : undefined;

    if (!luxury || !rawCategory) {
      await sendMessageToGroup(
        groupJid,
        "Uso: `/shop buy luxury <category> <n>`\nEjemplo: `/shop buy luxury moto 1`",
      );
      return;
    }

    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    if (!canBuyLuxury(player.ownedLuxuryIds, luxury.id)) {
      await sendMessageToGroup(
        groupJid,
        `🔒 @${removeLidSuffix(userJid)} ya tiene *${luxury.name}*. Solo puedes tener uno.`,
        [userJid],
      );
      return;
    }

    const debited = await this.walletService.debit(
      groupJid,
      userJid,
      luxury.price,
    );

    if (!debited) {
      await sendMessageToGroup(
        groupJid,
        `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${luxury.name}* (*${formatLuxuryPrice(luxury.price)}*).`,
        [userJid],
      );
      return;
    }

    const added = await this.userService.addLuxury(groupJid, userJid, luxury.id);
    if (!added) {
      await this.walletService.credit(groupJid, userJid, luxury.price);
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

  private async handleSellLuxury(
    groupJid: string,
    userJid: string,
    rawCategory: string | undefined,
    rawIndex: string | undefined,
  ): Promise<void> {
    const index = parseIndex(rawIndex);
    const luxury =
      rawCategory && index
        ? getLuxuryByCategoryIndex(rawCategory, index, this.luxuries)
        : undefined;

    if (!luxury || !rawCategory) {
      await sendMessageToGroup(
        groupJid,
        "Uso: `/shop sell luxury <category> <n>`\nEjemplo: `/shop sell luxury moto 1`",
      );
      return;
    }

    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    if (!ownsLuxury(player.ownedLuxuryIds, luxury.id)) {
      await sendMessageToGroup(
        groupJid,
        `💎 @${removeLidSuffix(userJid)} no tiene *${luxury.name}* para vender.`,
        [userJid],
      );
      return;
    }

    const removed = await this.userService.removeLuxury(
      groupJid,
      userJid,
      luxury.id,
    );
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
      payout > 0
        ? await this.walletService.credit(groupJid, userJid, payout)
        : null;

    await sendMessageToGroup(
      groupJid,
      [
        `💎 @${removeLidSuffix(userJid)} vendió *${luxury.name}*`,
        `💰 Recuperas *${formatLuxuryPrice(payout)}* (90%)`,
        credited ? `Balance: *${formatCopCurrency(credited.balance)}*` : `Balance sin cambio.`,
      ].join("\n"),
      [userJid],
    );
  }

  private async handleBuyFishRod(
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

    const debited = await this.walletService.debit(groupJid, userJid, rod.price);
    if (!debited) {
      await sendMessageToGroup(
        groupJid,
        `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${rod.name}* (*${formatRodPrice(rod.price)}*).`,
        [userJid],
      );
      return;
    }

    await this.userService.setFishingRod(groupJid, userJid, {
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

  private async handleBuyFishAnvil(
    groupJid: string,
    userJid: string,
  ): Promise<void> {
    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    if (player.hasAnvil) {
      await sendMessageToGroup(
        groupJid,
        `🔨 @${removeLidSuffix(userJid)} ya tiene un yunque. Usa \`/anvil\`.`,
        [userJid],
      );
      return;
    }

    const debited = await this.walletService.debit(
      groupJid,
      userJid,
      ANVIL_PRICE,
    );
    if (!debited) {
      await sendMessageToGroup(
        groupJid,
        `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para el yunque (*${formatAnvilPrice(ANVIL_PRICE)}*).`,
        [userJid],
      );
      return;
    }

    await this.userService.setHasAnvil(groupJid, userJid);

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

  private async handleSellFishStack(
    groupJid: string,
    userJid: string,
    rawIndex: string | undefined,
  ): Promise<void> {
    const index = parseIndex(rawIndex);
    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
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

    const removed = await this.userService.removeFishLoot(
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
      payout > 0
        ? await this.walletService.credit(groupJid, userJid, payout)
        : null;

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

  private async handleSellFishAll(
    groupJid: string,
    userJid: string,
  ): Promise<void> {
    const { removed } = await this.userService.clearFishLoot(groupJid, userJid);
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
      payout > 0
        ? await this.walletService.credit(groupJid, userJid, payout)
        : null;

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
}
