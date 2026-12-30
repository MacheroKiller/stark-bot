import type { proto } from "baileys";
import { drugBuffs } from "../../core/player/drug-buffs";
import {
  formatDrugDuration,
  getDrugById,
  getDrugByIndex,
} from "../../core/player/drugs.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { InventoryService } from "../../database/services/InventoryService/inventory.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "💊 *Uso de drogas*",
  "• `/drug <1-4>` — usar una droga de tu bolsa",
  "• `/shop drug` — ver drogas y precios",
  "• `/shop buy drug <1-4>` — comprar",
].join("\n");

export class DrugCommand implements CommandHandler {
  command = Commands.DRUG;
  requiresCasino = true;
  description = "Usar un buff de droga con duración desde tu bolsa";

  constructor(
    private readonly inventory: InventoryService = new InventoryService(),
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

    const drug =
      (/^\d+$/.test(token) ? getDrugByIndex(Number(token)) : undefined) ??
      getDrugById(token);

    if (!drug) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    const consumed = await this.inventory.consumeDrug(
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

    drugBuffs.activate(groupSender, userSender, drug.effect, drug.durationMs);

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
