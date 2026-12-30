import type { proto } from "baileys";
import { LUXURIES, type Luxury } from "../../core/player/luxuries.catalog";
import {
  buildShopDrinkMenu,
  buildShopDrugMenu,
  buildShopMenu,
  buildShopSwordTierList,
  buildShopSwordTiersMenu,
} from "../../core/player/shop.menu";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";
import { handleBuyDrink } from "./shop/drinks";
import { handleBuyDrug } from "./shop/drugs";
import {
  handleBuyFishAnvil,
  handleBuyFishRod,
  handleSellFishAll,
  handleSellFishStack,
  showFishMenu,
} from "./shop/fish";
import {
  handleBuyLuxury,
  handleSellLuxury,
  showLuxuryCategory,
  showLuxuryMenu,
} from "./shop/luxuries";
import { parseSwordTier } from "./shop/parse";
import { handleBuySword } from "./shop/swords";

const USAGE = [
  "*Tienda*",
  "",
  "`/shop` — menú de categorías",
  "",
  "Más ayuda: `/help shop`",
].join("\n");

export class ShopCommand implements CommandHandler {
  command = Commands.SHOP;
  description = "Tienda: /shop · bebidas, drogas, espadas, lujos y pesca";

  constructor(
    private readonly walletService: WalletService = new WalletService(),
    private readonly userService: UserService = new UserService(),
    private readonly luxuries: readonly Luxury[] = LUXURIES,
    private readonly groupService: Pick<
      GroupService,
      "findByWhatsappId" | "isCasinoEnabled"
    > = new GroupService(),
  ) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());

    if (parts.length === 0) {
      const group = await this.groupService.findByWhatsappId(groupSender);
      await sendMessageToGroup(
        groupSender,
        buildShopMenu(this.groupService.isCasinoEnabled(group)),
      );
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
      await handleBuyDrink(
        this.walletService,
        this.userService,
        groupSender,
        userSender,
        parts[2],
      );
      return;
    }

    if (
      parts.length === 3 &&
      parts[0] === "buy" &&
      (parts[1] === "drug" || parts[1] === "drugs")
    ) {
      await handleBuyDrug(
        this.walletService,
        this.userService,
        groupSender,
        userSender,
        parts[2],
      );
      return;
    }

    if (
      parts.length === 4 &&
      parts[0] === "buy" &&
      (parts[1] === "luxury" || parts[1] === "lujos" || parts[1] === "lujo")
    ) {
      await handleBuyLuxury(
        this.walletService,
        this.userService,
        this.luxuries,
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
      await handleSellLuxury(
        this.walletService,
        this.userService,
        this.luxuries,
        groupSender,
        userSender,
        parts[2],
        parts[3],
      );
      return;
    }

    if (parts[0] === "luxury" || parts[0] === "lujos" || parts[0] === "lujo") {
      if (parts.length === 1) {
        await showLuxuryMenu(
          this.userService,
          this.luxuries,
          groupSender,
          userSender,
        );
        return;
      }

      if (parts.length === 2) {
        await showLuxuryCategory(
          this.userService,
          this.luxuries,
          groupSender,
          userSender,
          parts[1]!,
        );
        return;
      }
    }

    if (
      parts.length === 4 &&
      parts[0] === "buy" &&
      (parts[1] === "sword" || parts[1] === "swords")
    ) {
      await handleBuySword(
        this.walletService,
        this.userService,
        groupSender,
        userSender,
        parts[2],
        parts[3],
      );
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
        await showFishMenu(this.userService, groupSender, userSender);
        return;
      }
    }

    if (
      parts.length >= 3 &&
      parts[0] === "buy" &&
      (parts[1] === "fish" || parts[1] === "fishing")
    ) {
      if (parts[2] === "anvil") {
        await handleBuyFishAnvil(
          this.walletService,
          this.userService,
          groupSender,
          userSender,
        );
        return;
      }
      if (parts[2] === "rod" || parts[2] === "rods") {
        await handleBuyFishRod(
          this.walletService,
          this.userService,
          groupSender,
          userSender,
          parts[3],
        );
        return;
      }
    }

    if (
      parts.length >= 3 &&
      parts[0] === "sell" &&
      (parts[1] === "fish" || parts[1] === "fishing")
    ) {
      if (parts[2] === "all") {
        await handleSellFishAll(
          this.walletService,
          this.userService,
          groupSender,
          userSender,
        );
        return;
      }
      await handleSellFishStack(
        this.walletService,
        this.userService,
        groupSender,
        userSender,
        parts[2],
      );
      return;
    }

    await sendMessageToGroup(groupSender, USAGE);
  }
}
