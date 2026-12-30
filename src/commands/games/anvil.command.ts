import type { proto } from "baileys";
import {
  BOOKS_PER_COMBINE,
  ENCHANT_BOOKS,
  bookCombination,
  enchantLevelLabel,
  getEnchantBook,
  pickBookToApply,
  type EnchantKind,
  type EnchantLevel,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import {
  DEFAULT_ROD_ENCHANTMENTS,
  type FishingProfile,
} from "../../database/interfaces/fishing-profile.interface";
import { FishingService } from "../../database/services/FishingService/fishing.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const KIND_LABEL: Record<EnchantKind, string> = {
  luck: "Luck of the Sea",
  lure: "Lure",
};

const KIND_ALIASES: Record<string, EnchantKind> = {
  luck: "luck",
  luckofthesea: "luck",
  lots: "luck",
  lure: "lure",
};

const LEVEL_ALIASES: Record<string, 1 | 2 | 3> = {
  "1": 1,
  "2": 2,
  "3": 3,
  i: 1,
  ii: 2,
  iii: 3,
};

const COMBINE_WORDS = ["combine", "combinar"];

const USAGE = [
  "`/anvil luck|lure <1-3>` — aplicar ese libro a la caña",
  "`/anvil combine luck|lure <1-2>` — unir 2 libros iguales en uno mejor",
].join("\n");

function bookQty(profile: FishingProfile, bookId: string): number {
  return profile.enchantBooks.find((s) => s.id === bookId)?.qty ?? 0;
}

function rodLevel(profile: FishingProfile, kind: EnchantKind): EnchantLevel {
  const enchants = profile.rodEnchantments ?? DEFAULT_ROD_ENCHANTMENTS;
  return kind === "luck" ? enchants.luckOfTheSea : enchants.lure;
}

function kindSection(profile: FishingProfile, kind: EnchantKind): string[] {
  const current = rodLevel(profile, kind);
  const lines = [`${KIND_LABEL[kind]}: *${enchantLevelLabel(current)}*`];

  for (const book of ENCHANT_BOOKS.filter((b) => b.kind === kind)) {
    const qty = bookQty(profile, book.id);
    if (qty === 0) continue;
    lines.push(`  📖 ${enchantLevelLabel(book.level)} ×${qty}`);
    if (book.level > current) {
      lines.push(`  → \`/anvil ${kind} ${book.level}\` · *${book.xpCost} XP*`);
    }
    const recipe = bookCombination(kind, book.level);
    if (recipe && qty >= BOOKS_PER_COMBINE) {
      lines.push(
        `  → \`/anvil combine ${kind} ${book.level}\` · *${recipe.xpCost} XP*`,
      );
    }
  }
  if (lines.length === 1) lines.push("  sin libros");
  return lines;
}

function buildAnvilMenu(profile: FishingProfile): string {
  return [
    "*Anvil*",
    "",
    `Tu XP de pesca: *${profile.xp}*`,
    "",
    ...kindSection(profile, "luck"),
    "",
    ...kindSection(profile, "lure"),
    "",
    USAGE,
    "",
    "Libros I y II: pescando (tesoro). Los III: combinando dos II.",
  ].join("\n");
}

export class AnvilCommand implements CommandHandler {
  command = Commands.ANVIL;
  description = "Encantar la caña o combinar libros con XP (requiere yunque)";
  constructor(
    private readonly fishing: FishingService = new FishingService(),
  ) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

    const profile = await this.fishing.getProfile(groupSender, userSender);
    const reply = (text: string) =>
      sendMessageToGroup(groupSender, text, [userSender]);
    const who = `@${removeLidSuffix(userSender)}`;

    if (!profile.hasAnvil) {
      await reply(
        `🔨 ${who} necesita un yunque. Compralo con \`/shop buy fish anvil\`.`,
      );
      return;
    }

    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());

    if (parts.length === 0) {
      await sendMessageToGroup(groupSender, buildAnvilMenu(profile));
      return;
    }

    const combining = COMBINE_WORDS.includes(parts[0]!);
    const [kindRaw = "", levelRaw] = combining ? parts.slice(1) : parts;
    const kind = KIND_ALIASES[kindRaw];
    const level = levelRaw ? LEVEL_ALIASES[levelRaw] : undefined;

    // Combining always needs the level; applying can pick the best book.
    if (!kind || (levelRaw && !level) || (combining && !level)) {
      await sendMessageToGroup(groupSender, `⚠️ Uso:\n${USAGE}`);
      return;
    }

    const text = combining
      ? await this.combine(profile, groupSender, userSender, who, kind, level!)
      : await this.enchant(profile, groupSender, userSender, who, kind, level);
    await reply(text);
  }

  private async enchant(
    profile: FishingProfile,
    groupJid: string,
    userJid: string,
    who: string,
    kind: EnchantKind,
    level: 1 | 2 | 3 | undefined,
  ): Promise<string> {
    if (!profile.rodId) {
      return `🔨 ${who} no tiene caña equipada. \`/shop buy fish rod <1-6>\`.`;
    }

    const current = rodLevel(profile, kind);
    if (current >= 3) {
      return `🔨 ${who} ya tiene ese encantamiento al máximo.`;
    }
    if (level && level <= current) {
      return `🔨 ${who} ya tiene *${KIND_LABEL[kind]} ${enchantLevelLabel(current)}*. Usá un libro de mayor nivel.`;
    }

    const xp = profile.xp;
    const book = level
      ? getEnchantBook(kind, level)
      : pickBookToApply(kind, current, profile.enchantBooks, xp);
    if (!book) {
      return `📖 ${who} no tiene libros de *${KIND_LABEL[kind]}* que mejoren la caña.\nSe consiguen pescando (tesoro) o con \`/anvil combine\`.`;
    }
    if (bookQty(profile, book.id) < 1) {
      const source =
        book.level === 3
          ? "Se consigue pescando (tesoro) o combinando dos libros II: "
          : "Se consigue pescando (tesoro) o con ";
      return `📖 ${who} no tiene *${book.name}*.\n${source}\`/anvil combine\`.`;
    }
    if (xp < book.xpCost) return missingXp(who, book.xpCost, xp);

    const updated = await this.fishing.applyEnchantBook(
      groupJid,
      userJid,
      book,
    );
    if (!updated) return changedMeanwhile(who);

    return [
      `🔨 ${who} aplicó *${KIND_LABEL[kind]} ${enchantLevelLabel(book.level)}*`,
      `📖 Consumió *${book.name}* · ✨ −${book.xpCost} XP (queda *${updated.xp}*)`,
    ].join("\n");
  }

  private async combine(
    profile: FishingProfile,
    groupJid: string,
    userJid: string,
    who: string,
    kind: EnchantKind,
    level: 1 | 2 | 3,
  ): Promise<string> {
    const recipe = bookCombination(kind, level);
    if (!recipe) {
      return `🔨 ${who} *${KIND_LABEL[kind]} ${enchantLevelLabel(level)}* ya es el nivel máximo.`;
    }

    const { from, to, xpCost } = recipe;
    const have = bookQty(profile, from.id);
    if (have < BOOKS_PER_COMBINE) {
      return `📖 ${who} necesita *${BOOKS_PER_COMBINE}* de *${from.name}* (tenés *${have}*).`;
    }
    const xp = profile.xp;
    if (xp < xpCost) return missingXp(who, xpCost, xp);

    const updated = await this.fishing.combineEnchantBooks(groupJid, userJid, {
      fromId: from.id,
      qty: BOOKS_PER_COMBINE,
      toId: to.id,
      xpCost,
    });
    if (!updated) return changedMeanwhile(who);

    return [
      `🔨 ${who} combinó *${BOOKS_PER_COMBINE}× ${from.name}*`,
      `📖 Obtuvo *${to.name}* · ✨ −${xpCost} XP (queda *${updated.xp}*)`,
    ].join("\n");
  }
}

function missingXp(who: string, needed: number, have: number): string {
  return [
    `✨ ${who} no tiene suficiente XP.`,
    `Necesita *${needed} XP* (tenés *${have}*). Seguí pescando con \`/fish\`.`,
  ].join("\n");
}

function changedMeanwhile(who: string): string {
  return `⚠️ ${who} tu inventario cambió recién. No se gastó nada, probá de nuevo.`;
}
