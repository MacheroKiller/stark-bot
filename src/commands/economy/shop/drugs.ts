import {
  formatDrugPrice,
  getDrugByIndex,
} from "../../../core/player/drugs.catalog";
import type { ShopServices } from "./shop-services";
import type { WalletService } from "../../../database/services/WalletService/wallet.service";
import { buyStack } from "./buy-stack";

export async function handleBuyDrug(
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
    resolve: (index) => getDrugByIndex(index),
    usage: "Uso: `/shop buy drug <1-4>`\nEjemplo: `/shop buy drug 4`",
    emoji: "💊",
    formatPrice: formatDrugPrice,
    useHint: (index) => `Usar: \`/drug ${index}\``,
    addToBag: (group, user, id) => inventory.addDrug(group, user, id, 1),
  });
}
