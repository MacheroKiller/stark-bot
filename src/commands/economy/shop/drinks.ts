import {
  formatPotionPrice,
  getPotionByIndex,
} from "../../../core/player/potions.catalog";
import type { ShopServices } from "./shop-services";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { buyStack } from "./buy-stack";

export async function handleBuyDrink(
  walletService: WalletService,
  { inventory }: Pick<ShopServices, "inventory">,
  groupJid: string,
  userJid: string,
  rawIndex: string | undefined,
): Promise<void> {
  await buyStack({
    walletService,
    groupJid,
    userJid,
    rawIndex,
    resolve: (index) => getPotionByIndex(index),
    usage: "Uso: `/shop buy drink <1-5>`\nEjemplo: `/shop buy drink 1`",
    emoji: "🍺",
    formatPrice: formatPotionPrice,
    useHint: (index) => `Usar: \`/drink ${index}\``,
    addToBag: (group, user, id) => inventory.addPotion(group, user, id, 1),
  });
}
