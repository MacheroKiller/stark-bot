import type { proto } from "baileys";
import {
  formatFishingInventory,
  ownedFishingStacks,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

export class InventoryCommand implements CommandHandler {
  command = Commands.INVENTORY;
  description = "Ver ítems de pesca con número y cantidad";

  constructor(private readonly userService: UserService = new UserService()) {}

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n`/inventory` — tus ítems de pesca",
      );
      return;
    }

    const player = await this.userService.findOrCreatePlayer(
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
