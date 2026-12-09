import type { proto } from "baileys";
import { drugBuffs } from "../../core/player/drug-buffs";
import {
  formatDrugDuration,
  getDrugById,
  getDrugByIndex,
} from "../../core/player/drugs.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const USAGE = [
  "💊 *Drug usage*",
  "• `/drug <1-3>` — usar una droga de tu bolsa (efecto 2 min)",
  "• `/shop drug` — ver drogas y precios",
  "• `/shop buy drug <1-3>` — comprar",
].join("\n");

export class DrugCommand implements CommandHandler {
  command = Commands.DRUG;
  description = "Use a timed drug buff from your bag";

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
        "This command only works inside a group.\n" + USAGE,
      );
      return;
    }

    const token = message.trim().split(/\s+/).slice(1)[0]?.toLowerCase();
    if (!token) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    const drug =
      (/^\d+$/.test(token) ? getDrugByIndex(Number(token)) : undefined) ??
      getDrugById(token);

    if (!drug) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    const consumed = await this.userService.consumeDrug(
      groupSender,
      userSender,
      drug.id,
    );

    if (!consumed) {
      await sendMessageToGroup(
        groupSender,
        `💊 @${removeLidSuffix(userSender)} no tiene *${drug.name}*. Cómprala con \`/shop buy drug\`.`,
        [userSender],
      );
      return;
    }

    drugBuffs.activate(groupSender, userSender, drug.effect);

    await sendMessageToGroup(
      groupSender,
      [
        `💊 @${removeLidSuffix(userSender)} usó *${drug.name}*`,
        `⏱ Efecto activo por *${formatDrugDuration()}*`,
        `_${drug.description}_`,
      ].join("\n"),
      [userSender],
    );
  }
}
