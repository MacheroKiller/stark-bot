import type { proto } from "baileys";
import {
  fishingCooldown,
  getRodById,
  isEnchantBookLootId,
  rollFishingCatch,
  rollFishingXp,
  type RodEnchantments,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { DEFAULT_ROD_ENCHANTMENTS } from "../../database/interfaces/user.interface";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "*Fish*",
  "",
  "`/fish` — lanzar la caña equipada",
  "",
  "Comprá caña: `/shop buy fish rod <1-6>`",
  "Cooldown: *15s*",
].join("\n");

export class FishCommand implements CommandHandler {
  command = Commands.FISH;
  description = "Pescar con la caña equipada";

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
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const player = await this.userService.findOrCreatePlayer(
      groupSender,
      userSender,
    );
    const rodItem = player.inventory.fishingRod;
    if (!rodItem?.id) {
      await sendMessageToGroup(
        groupSender,
        `🎣 @${removeLidSuffix(userSender)} no tiene caña. Comprá una con \`/shop buy fish rod <1-6>\`.`,
        [userSender],
      );
      return;
    }

    const rod = getRodById(rodItem.id);
    if (!rod) {
      await sendMessageToGroup(
        groupSender,
        `🎣 @${removeLidSuffix(userSender)} tiene una caña inválida. Comprá otra en \`/shop fish\`.`,
        [userSender],
      );
      return;
    }

    const remaining = fishingCooldown.remainingMs(groupSender, userSender);
    if (remaining > 0) {
      const secs = Math.ceil(remaining / 1000);
      await sendMessageToGroup(
        groupSender,
        `⏳ @${removeLidSuffix(userSender)} espera *${secs}s* para pescar de nuevo.`,
        [userSender],
      );
      return;
    }

    if (!fishingCooldown.tryAcquire(groupSender, userSender)) {
      return;
    }

    const enchants: RodEnchantments =
      player.rodEnchantments ?? { ...DEFAULT_ROD_ENCHANTMENTS };
    const result = rollFishingCatch(rod, enchants);
    const xpGain = rollFishingXp(result.kind);
    const { total: xpTotal } = await this.userService.addFishingXp(
      groupSender,
      userSender,
      xpGain,
    );

    if (result.kind === "miss") {
      await sendMessageToGroup(
        groupSender,
        `🎣 @${removeLidSuffix(userSender)} no pescó nada. (+${xpGain} XP · total *${xpTotal}*)`,
        [userSender],
      );
      return;
    }

    if (isEnchantBookLootId(result.item.id)) {
      await this.userService.addEnchantBook(
        groupSender,
        userSender,
        result.item.id,
        1,
      );
    } else {
      await this.userService.addFishLoot(
        groupSender,
        userSender,
        result.item.id,
        1,
      );
    }

    await sendMessageToGroup(
      groupSender,
      `🎣 @${removeLidSuffix(userSender)} pescó *${result.item.name}*. (+${xpGain} XP · total *${xpTotal}*)`,
      [userSender],
    );
  }
}
