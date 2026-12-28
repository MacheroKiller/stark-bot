import type { proto } from "baileys";
import {
  enchantLevelLabel,
  getEnchantBook,
  getLootByIndex,
  getRodByIndex,
  isEnchantBookLootId,
} from "../../core/games/fishing";
import {
  TEXT_SENDER,
  type TextSender,
} from "../../core/whatsapp/whatsapp.tokens";
import { UserService } from "../../database/services/UserService/user.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import { BaseCommand, Command } from "../../framework/command";
import { requireGroup } from "../shared/require-group";
import { GIVE_USAGE, parseGiveCommand } from "./give.parse";

@Command(
  {
    command: Commands.GIVE,
    description: "Owner: dar XP, pesca, libros, cañas o yunque",
    requiresOwner: true,
    locked: true,
  },
  UserService,
  TEXT_SENDER,
)
export class GiveCommand extends BaseCommand {
  constructor(
    private readonly userService: UserService,
    private readonly send: TextSender,
  ) {
    super();
  }

  override async execute(
    message: string,
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupJid, GIVE_USAGE, this.send))) return;

    const parsed = parseGiveCommand(message);
    if (!parsed.ok) {
      await this.send(groupJid, GIVE_USAGE);
      return;
    }

    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const targetJid = parsed.target === "me" ? userSender : mentionedJid;
    if (!targetJid) {
      await this.send(groupJid, GIVE_USAGE);
      return;
    }

    const mention = `@${removeLidSuffix(targetJid)}`;
    const action = parsed.action;

    if (action.kind === "xp") {
      const result = await this.userService.addFishingXp(
        groupJid,
        targetJid,
        action.amount,
      );
      await this.send(
        groupJid,
        `🎣 ${mention} recibió *${action.amount} XP* de pesca. Total: *${result.total}*.`,
        [targetJid],
      );
      return;
    }

    if (action.kind === "fish") {
      const item = getLootByIndex(action.index);
      if (!item) {
        await this.send(groupJid, "⚠️ Ese número no está en el catálogo.");
        return;
      }
      if (isEnchantBookLootId(item.id)) {
        await this.userService.addEnchantBook(
          groupJid,
          targetJid,
          item.id,
          action.qty,
        );
      } else {
        await this.userService.addFishLoot(
          groupJid,
          targetJid,
          item.id,
          action.qty,
        );
      }
      await this.send(
        groupJid,
        `🎁 ${mention} recibió *${item.name}* ×${action.qty}.`,
        [targetJid],
      );
      return;
    }

    if (action.kind === "book") {
      const book = getEnchantBook(action.enchant, action.level);
      if (!book) {
        await this.send(groupJid, GIVE_USAGE);
        return;
      }
      await this.userService.addEnchantBook(
        groupJid,
        targetJid,
        book.id,
        action.qty,
      );
      await this.send(
        groupJid,
        `🎁 ${mention} recibió *${book.name}* ×${action.qty}.`,
        [targetJid],
      );
      return;
    }

    if (action.kind === "rod") {
      const rod = getRodByIndex(action.tier);
      if (!rod) {
        await this.send(groupJid, "⚠️ La caña va del *1* al *6*.");
        return;
      }
      await this.userService.setFishingRodWithEnchants(
        groupJid,
        targetJid,
        { id: rod.id, name: rod.name },
        { luckOfTheSea: action.luck, lure: action.lure },
      );
      const enchants =
        action.luck === 0 && action.lure === 0
          ? "sin encantar"
          : `Luck ${enchantLevelLabel(action.luck)} · Lure ${enchantLevelLabel(action.lure)}`;
      await this.send(
        groupJid,
        `🎣 ${mention} recibió *${rod.name}* (${enchants}).`,
        [targetJid],
      );
      return;
    }

    await this.userService.setHasAnvil(groupJid, targetJid);
    await this.send(groupJid, `🔨 ${mention} recibió un *yunque*.`, [
      targetJid,
    ]);
  }
}
