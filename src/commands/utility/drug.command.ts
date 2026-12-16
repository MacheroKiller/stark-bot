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
  "💊 *Uso de drogas*",
  "• `/drug <1-4>` — usar una droga de tu bolsa",
  "• `/shop drug` — ver drogas y precios",
  "• `/shop buy drug <1-4>` — comprar",
].join("\n");

export class DrugCommand implements CommandHandler {
  command = Commands.DRUG;
  description = "Usar un buff de droga con duración desde tu bolsa";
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

    drugBuffs.activate(
      groupSender,
      userSender,
      drug.effect,
      drug.durationMs,
    );

    await sendMessageToGroup(
      groupSender,
      [
        `💊 @${removeLidSuffix(userSender)} usó *${drug.name}*`,
        `⏱ Activo por *${formatDrugDuration(drug.durationMs)}*`,
        `_${drug.description}_`,
      ].join("\n"),
      [userSender],
    );
  }
}
