import type { proto } from "baileys";
import { DEFAULT_PLAYER_HP } from "../../database/interfaces/player-profile.interface";
import {
  formatPotionHeal,
  getPotionById,
  getPotionByIndex,
} from "../../core/player/potions.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { InventoryService } from "../../database/services/InventoryService/inventory.service";
import { CombatService } from "../../database/services/CombatService/combat.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";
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

  constructor(
    private readonly players: PlayerService = new PlayerService(),
    private readonly inventory: InventoryService = new InventoryService(),
    private readonly combat: CombatService = new CombatService(),
  ) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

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

    const player = await this.players.findOrCreatePlayer(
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

    const consumed = await this.inventory.consumePotion(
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

    const healed = await this.combat.healHp(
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
