import type { proto } from "baileys";
import {
  DEFAULT_PLAYER_HP,
} from "../../database/interfaces/user.interface";
import {
  formatPotionHeal,
  getPotionById,
  getPotionByIndex,
} from "../../core/player/potions.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { formatHpHearts } from "./hp.command";

const USAGE = [
  "*Bebidas*",
  "",
  "`/drink <1-5>` — beber un licor de tu bolsa",
  "`/shop drink` — ver licores",
  "",
  "Más ayuda: `/help shop`",
].join("\n");

export class DrinkCommand implements CommandHandler {
  command = Commands.DRINK;
  description = "Drink a healing liquor from your bag";
  requiresCasino = true;

  constructor(private readonly userService: UserService = new UserService()) {}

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

    const token = message.trim().split(/\s+/).slice(1)[0]?.toLowerCase();
    if (!token) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    const potion =
      (/^\d+$/.test(token) ? getPotionByIndex(Number(token)) : undefined) ??
      getPotionById(token);

    if (!potion) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    const player = await this.userService.findOrCreatePlayer(
      groupSender,
      userSender,
    );

    if (player.hp >= DEFAULT_PLAYER_HP) {
      await sendMessageToGroup(
        groupSender,
        [
          `🍺 @${removeLidSuffix(userSender)} ya está a full HP.`,
          "No se gastó ninguna bebida.",
          formatHpHearts(player.hp),
        ].join("\n"),
        [userSender],
      );
      return;
    }

    const consumed = await this.userService.consumePotion(
      groupSender,
      userSender,
      potion.id,
    );

    if (!consumed) {
      await sendMessageToGroup(
        groupSender,
        `🍺 @${removeLidSuffix(userSender)} no tiene *${potion.name}*. Cómprala con \`/shop buy drink\`.`,
        [userSender],
      );
      return;
    }

    const healed = await this.userService.healHp(
      groupSender,
      userSender,
      potion.heal,
    );

    await sendMessageToGroup(
      groupSender,
      [
        `🍺 @${removeLidSuffix(userSender)} bebió *${potion.name}* (+${formatPotionHeal(potion.heal)})`,
        formatHpHearts(healed.hp),
      ].join("\n"),
      [userSender],
    );
  }
}
