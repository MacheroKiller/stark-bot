import type { proto } from "baileys";
import {
  formatFishingInventory,
  ownedFishingStacks,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

export class InventoryCommand implements CommandHandler {
  command = Commands.INVENTORY;
  description = "Ver ítems de pesca con número y cantidad";

  constructor(private readonly players: PlayerService = new PlayerService()) {}

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, "`/inventory` — tus ítems de pesca")))
      return;

    const player = await this.players.findOrCreatePlayer(
      groupSender,
      userSender,
    );
    const stacks = ownedFishingStacks(
      player.inventory.fish ?? [],
      player.inventory.enchantBooks ?? [],
    );
    await sendMessageToGroup(
      groupSender,
      `🎒 @${removeLidSuffix(userSender)}\n${formatFishingInventory(stacks)}`,
      [userSender],
    );
  }
}
