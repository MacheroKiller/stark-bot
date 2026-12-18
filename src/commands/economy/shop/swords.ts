import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import {
  canBuyWeapon,
  formatWeaponPrice,
  getWeaponsByTier,
  ownsWeapon,
} from "../../../core/player/weapons.catalog";
import { sendMessageToGroup } from "../../../core/whatsapp/send-message";
import type { UserService } from "../../../database/services/UserService/user.service";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import { parseIndex, parseSwordTier } from "./parse";

export async function handleBuySword(
  walletService: WalletService,
  userService: UserService,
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

  const player = await userService.findOrCreatePlayer(groupJid, userJid);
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

  const debited = await walletService.debit(groupJid, userJid, weapon.price);

  if (!debited) {
    await sendMessageToGroup(
      groupJid,
      `💸 @${removeLidSuffix(userJid)} no tiene suficiente balance para *${weapon.name}* (*${formatWeaponPrice(weapon.price)}*).`,
      [userJid],
    );
    return;
  }

  await userService.setHandWeapon(groupJid, userJid, {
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
