import type { proto } from "baileys";
import {
  bookForNextEnchant,
  enchantLevelLabel,
  type EnchantKind,
  type EnchantLevel,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { DEFAULT_ROD_ENCHANTMENTS } from "../../database/interfaces/user.interface";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

function bookQty(
  stacks: readonly { id: string; qty: number }[],
  bookId: string,
): number {
  return stacks.find((s) => s.id === bookId)?.qty ?? 0;
}

function buildAnvilMenu(
  luck: EnchantLevel,
  lure: EnchantLevel,
  books: readonly { id: string; qty: number }[],
  fishingXp: number,
): string {
  const luckBook = bookForNextEnchant("luck", luck);
  const lureBook = bookForNextEnchant("lure", lure);

  const luckLine =
    luckBook == null
      ? "  → máximo"
      : `  → \`/anvil luck\` · *${luckBook.name}* ×${bookQty(books, luckBook.id)} · *${luckBook.xpCost} XP*`;

  const lureLine =
    lureBook == null
      ? "  → máximo"
      : `  → \`/anvil lure\` · *${lureBook.name}* ×${bookQty(books, lureBook.id)} · *${lureBook.xpCost} XP*`;

  return [
    "*Anvil*",
    "",
    `Tu XP de pesca: *${fishingXp}*`,
    "",
    `Luck of the Sea: *${enchantLevelLabel(luck)}*`,
    luckLine,
    "",
    `Lure: *${enchantLevelLabel(lure)}*`,
    lureLine,
    "",
    "_Requiere yunque + *libro* + *XP* (más XP si el libro es mejor)._",
    "Libros: solo pescando (categoría tesoro).",
  ].join("\n");
}

export class AnvilCommand implements CommandHandler {
  command = Commands.ANVIL;
  description = "Encantar la caña con libro y XP (requiere yunque)";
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
        "Este comando solo funciona en un grupo.\n`/anvil` — encantar caña con libro y XP",
      );
      return;
    }

    const player = await this.userService.findOrCreatePlayer(
      groupSender,
      userSender,
    );

    if (!player.hasAnvil) {
      await sendMessageToGroup(
        groupSender,
        `🔨 @${removeLidSuffix(userSender)} necesita un yunque. Compralo con \`/shop buy fish anvil\`.`,
        [userSender],
      );
      return;
    }

    if (!player.inventory.fishingRod?.id) {
      await sendMessageToGroup(
        groupSender,
        `🔨 @${removeLidSuffix(userSender)} no tiene caña equipada. \`/shop buy fish rod <1-6>\`.`,
        [userSender],
      );
      return;
    }

    const enchants = player.rodEnchantments ?? { ...DEFAULT_ROD_ENCHANTMENTS };
    const books = player.inventory.enchantBooks ?? [];
    const fishingXp = player.fishingXp ?? 0;
    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());
    const kindRaw = parts[0];

    if (!kindRaw) {
      await sendMessageToGroup(
        groupSender,
        buildAnvilMenu(
          enchants.luckOfTheSea,
          enchants.lure,
          books,
          fishingXp,
        ),
      );
      return;
    }

    const kind: EnchantKind | null =
      kindRaw === "luck" || kindRaw === "luckofthesea" || kindRaw === "lots"
        ? "luck"
        : kindRaw === "lure"
          ? "lure"
          : null;

    if (!kind) {
      await sendMessageToGroup(
        groupSender,
        "Uso: `/anvil luck` o `/anvil lure`\n\n" +
          buildAnvilMenu(
            enchants.luckOfTheSea,
            enchants.lure,
            books,
            fishingXp,
          ),
      );
      return;
    }

    const current = kind === "luck" ? enchants.luckOfTheSea : enchants.lure;
    const book = bookForNextEnchant(kind, current);
    if (!book) {
      await sendMessageToGroup(
        groupSender,
        `🔨 @${removeLidSuffix(userSender)} ya tiene ese encantamiento al máximo.`,
        [userSender],
      );
      return;
    }

    if (bookQty(books, book.id) < 1) {
      await sendMessageToGroup(
        groupSender,
        [
          `📖 @${removeLidSuffix(userSender)} no tiene *${book.name}*.`,
          `Solo se consigue pescando (tesoro).`,
        ].join("\n"),
        [userSender],
      );
      return;
    }

    if (fishingXp < book.xpCost) {
      await sendMessageToGroup(
        groupSender,
        [
          `✨ @${removeLidSuffix(userSender)} no tiene suficiente XP.`,
          `Necesita *${book.xpCost} XP* (tenés *${fishingXp}*). Seguí pescando con \`/fish\`.`,
        ].join("\n"),
        [userSender],
      );
      return;
    }

    const spent = await this.userService.spendFishingXp(
      groupSender,
      userSender,
      book.xpCost,
    );
    if (!spent) {
      await sendMessageToGroup(
        groupSender,
        [
          `✨ @${removeLidSuffix(userSender)} no tiene suficiente XP.`,
          `Necesita *${book.xpCost} XP*.`,
        ].join("\n"),
        [userSender],
      );
      return;
    }

    const removed = await this.userService.removeEnchantBook(
      groupSender,
      userSender,
      book.id,
      1,
    );
    if (!removed) {
      await this.userService.addFishingXp(
        groupSender,
        userSender,
        book.xpCost,
      );
      await sendMessageToGroup(
        groupSender,
        `📖 @${removeLidSuffix(userSender)} no tiene *${book.name}*.`,
        [userSender],
      );
      return;
    }

    const updated = await this.userService.upgradeRodEnchant(
      groupSender,
      userSender,
      kind,
    );
    if (!updated) {
      await this.userService.addEnchantBook(
        groupSender,
        userSender,
        book.id,
        1,
      );
      await this.userService.addFishingXp(
        groupSender,
        userSender,
        book.xpCost,
      );
      await sendMessageToGroup(
        groupSender,
        `🔨 @${removeLidSuffix(userSender)} ya tiene ese encantamiento al máximo.`,
        [userSender],
      );
      return;
    }

    const next =
      kind === "luck"
        ? updated.rodEnchantments.luckOfTheSea
        : updated.rodEnchantments.lure;
    const label = kind === "luck" ? "Luck of the Sea" : "Lure";
    const xpLeft = spent.fishingXp ?? 0;

    await sendMessageToGroup(
      groupSender,
      [
        `🔨 @${removeLidSuffix(userSender)} aplicó *${label} ${enchantLevelLabel(next)}*`,
        `📖 Consumió *${book.name}* · ✨ −${book.xpCost} XP (queda *${xpLeft}*)`,
      ].join("\n"),
      [userSender],
    );
  }
}
