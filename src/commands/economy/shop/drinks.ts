import {
  formatPotionPrice,
  getPotionByIndex,
} from "../../../core/player/potions.catalog";
import type { UserService } from "../../../database/services/UserService/user.service";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { buyStack } from "./buy-stack";

export async function handleBuyDrink(
  walletService: WalletService,
  userService: UserService,
  groupJid: string,
  userJid: string,
  rawIndex: string | undefined,
): Promise<void> {
  await buyStack({
    walletService,
    userService,
    groupJid,
    userJid,
    rawIndex,
    resolve: (index) => getPotionByIndex(index),
    usage: "Uso: `/shop buy drink <1-5>`\nEjemplo: `/shop buy drink 1`",
    emoji: "🍺",
    formatPrice: formatPotionPrice,
    useHint: (index) => `Usar: \`/drink ${index}\``,
    addToBag: (group, user, id) => userService.addPotion(group, user, id, 1),
  });
}
