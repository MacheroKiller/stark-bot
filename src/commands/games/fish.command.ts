import type { proto } from "baileys";
import {
  fishingCooldown,
  getRodById,
  formatLootSellPrice,
  isEnchantBookLootId,
  MEGALODON_ID,
  rollFishingCatch,
  rollFishingXp,
  type RodEnchantments,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { DEFAULT_ROD_ENCHANTMENTS } from "../../database/interfaces/user.interface";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { FishingService } from "../../database/services/FishingService/fishing.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "*Fish*",
  "",
  "`/fish` — lanzar la caña equipada",
  "",
  "Comprá caña: `/shop buy fish rod <1-6>`",
  "Cooldown: *45 s*",
].join("\n");

export class FishCommand implements CommandHandler {
  command = Commands.FISH;
  description = "Pescar con la caña equipada";

  constructor(
    private readonly players: PlayerService = new PlayerService(),
    private readonly fishing: FishingService = new FishingService(),
  ) {}

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

    const player = await this.players.findOrCreatePlayer(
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

    const enchants: RodEnchantments = player.rodEnchantments ?? {
      ...DEFAULT_ROD_ENCHANTMENTS,
    };
    const result = rollFishingCatch(rod, enchants);
    const xpGain = rollFishingXp(result.kind);
    const { total: xpTotal } = await this.fishing.addFishingXp(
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
      await this.fishing.addEnchantBook(
        groupSender,
        userSender,
        result.item.id,
        1,
      );
    } else {
      await this.fishing.addFishLoot(
        groupSender,
        userSender,
        result.item.id,
        1,
      );
    }

    const tag = `@${removeLidSuffix(userSender)}`;
    const text =
      result.item.id === MEGALODON_ID
        ? [
            "🦈🦈🦈 *¡¡¡TIBURÓN!!!* 🦈🦈🦈",
            "",
            `😱 ¡${tag} sacó un *MEGALODÓN* del fondo del mar!`,
            `💰 Vale *${formatLootSellPrice(result.item.sellPrice)}*. ¡Qué bestia! 🔥`,
            `(+${xpGain} XP · total *${xpTotal}*)`,
          ].join("\n")
        : `🎣 ${tag} pescó *${result.item.name}*. (+${xpGain} XP · total *${xpTotal}*)`;
    await sendMessageToGroup(groupSender, text, [userSender]);
  }
}
