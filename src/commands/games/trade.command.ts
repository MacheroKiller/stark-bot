import type { proto } from "baileys";
import {
  getLootByIndex,
  isEnchantBookLootId,
  ownedLootQty,
} from "../../core/games/fishing";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import type { User } from "../../database/interfaces/user.interface";
import { UserService } from "../../database/services/UserService/user.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import {
  clearPendingConfirmation,
  getPendingConfirmation,
  listPendingConfirmations,
  setPendingConfirmation,
} from "../../shared/utils/pendingConfirmationStore/pendingConfirmationStore";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

const TRADE_TTL_MS = 2 * 60 * 1000;

interface TradeOffer {
  lootId: string;
  qty: number;
  index: number;
}

const USAGE = [
  "*Trade*",
  "",
  "`/trade @user <n> <qty>` — ofrecer un ítem",
  "`/trade` — ver ofertas",
  "`/trade accept` — intercambiar si ambos ofrecieron",
  "`/trade cancel` — cancelar tus ofertas",
  "",
  "Números: `/inventory`",
].join("\n");

function tradeKey(groupJid: string, from: string, to: string): string {
  return `trade:${groupJid}:${from}:${to}`;
}

function parseTradeKey(
  key: string,
  groupJid: string,
): { from: string; to: string } | null {
  const prefix = `trade:${groupJid}:`;
  if (!key.startsWith(prefix)) return null;
  const rest = key.slice(prefix.length);
  const splitAt = rest.indexOf(":");
  if (splitAt <= 0) return null;
  return { from: rest.slice(0, splitAt), to: rest.slice(splitAt + 1) };
}

export class TradeCommand implements CommandHandler {
  command = Commands.TRADE;
  description = "Intercambiar botín de pesca con otro jugador";

  constructor(private readonly userService: UserService = new UserService()) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "Este comando solo funciona en un grupo.\n" + USAGE,
      );
      return;
    }

    const parts = message.trim().split(/\s+/);
    const sub = parts[1]?.toLowerCase();

    if (!sub) {
      await this.showOffers(groupSender, userSender);
      return;
    }
    if (sub === "accept") {
      await this.accept(groupSender, userSender);
      return;
    }
    if (sub === "cancel") {
      await this.cancel(groupSender, userSender);
      return;
    }

    await this.offer(parts, groupSender, userSender, msgObj);
  }

  private offersInGroup(groupJid: string): {
    from: string;
    to: string;
    offer: TradeOffer;
  }[] {
    return listPendingConfirmations<TradeOffer>(`trade:${groupJid}:`)
      .map((entry) => {
        const parsed = parseTradeKey(entry.key, groupJid);
        if (!parsed) return null;
        return { ...parsed, offer: entry.data };
      })
      .filter((row): row is { from: string; to: string; offer: TradeOffer } =>
        row !== null,
      );
  }

  private async showOffers(groupJid: string, userJid: string): Promise<void> {
    const rows = this.offersInGroup(groupJid).filter(
      (row) => row.from === userJid || row.to === userJid,
    );
    if (rows.length === 0) {
      await sendMessageToGroup(groupJid, USAGE);
      return;
    }

    const partners = new Set<string>();
    for (const row of rows) {
      partners.add(row.from === userJid ? row.to : row.from);
    }

    const lines = ["*Trade*", ""];
    for (const other of partners) {
      const mine = getPendingConfirmation<TradeOffer>(
        tradeKey(groupJid, userJid, other),
      );
      const theirs = getPendingConfirmation<TradeOffer>(
        tradeKey(groupJid, other, userJid),
      );
      const who = `@${removeLidSuffix(other)}`;
      if (mine && theirs) {
        lines.push(
          `↔ ${who} · vos *${label(mine)}* · ellos *${label(theirs)}* · \`/trade accept\``,
        );
      } else if (mine) {
        lines.push(`→ ${who} · ofreciste *${label(mine)}* · falta su oferta`);
      } else if (theirs) {
        lines.push(`← ${who} · ofrece *${label(theirs)}* · falta tu oferta`);
      }
    }

    await sendMessageToGroup(groupJid, lines.join("\n"), [...partners]);
  }

  private async offer(
    parts: string[],
    groupJid: string,
    userJid: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const mentioned =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const indexRaw = parts[parts.length - 2];
    const qtyRaw = parts[parts.length - 1];

    if (!mentioned || parts.length < 4) {
      await sendMessageToGroup(groupJid, USAGE);
      return;
    }
    if (mentioned === userJid) {
      await sendMessageToGroup(groupJid, "No podés tradear con vos mismo.");
      return;
    }

    const index = Number(indexRaw);
    const qty = Number(qtyRaw);
    const loot = getLootByIndex(index);
    if (!loot || !Number.isInteger(index)) {
      await sendMessageToGroup(
        groupJid,
        "Ese número no es un ítem. Mirá `/inventory`.",
      );
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      await sendMessageToGroup(groupJid, "La cantidad tiene que ser un entero ≥ 1.");
      return;
    }

    const player = await this.userService.findOrCreatePlayer(groupJid, userJid);
    const have = ownedLootQty(
      player.inventory.fish ?? [],
      player.inventory.enchantBooks ?? [],
      loot.id,
    );
    if (have < qty) {
      await sendMessageToGroup(
        groupJid,
        `No tenés *${qty}* de *${loot.name}* (tenés *${have}*).`,
        [userJid],
      );
      return;
    }

    setPendingConfirmation<TradeOffer>(
      tradeKey(groupJid, userJid, mentioned),
      { lootId: loot.id, qty, index },
      TRADE_TTL_MS,
    );

    await sendMessageToGroup(
      groupJid,
      `🤝 @${removeLidSuffix(userJid)} ofreció *${loot.name} x${qty}* a @${removeLidSuffix(mentioned)}. El otro también tiene que ofrecer y después \`/trade accept\` (2 min).`,
      [userJid, mentioned],
    );
  }

  private async accept(groupJid: string, userJid: string): Promise<void> {
    const partners = new Set<string>();
    for (const row of this.offersInGroup(groupJid)) {
      if (row.from === userJid) partners.add(row.to);
      if (row.to === userJid) partners.add(row.from);
    }

    const ready = [...partners].filter((other) => {
      return (
        getPendingConfirmation<TradeOffer>(tradeKey(groupJid, userJid, other)) &&
        getPendingConfirmation<TradeOffer>(tradeKey(groupJid, other, userJid))
      );
    });

    if (ready.length === 0) {
      await sendMessageToGroup(
        groupJid,
        partners.size === 0
          ? "No tenés ofertas de trade."
          : "Falta la oferta del otro. Los dos tienen que usar `/trade @user <n> <qty>`.",
      );
      return;
    }

    const lines: string[] = [];
    const mentions: string[] = [];
    for (const other of ready) {
      const result = await this.swap(groupJid, userJid, other);
      lines.push(result);
      mentions.push(userJid, other);
    }
    await sendMessageToGroup(groupJid, lines.join("\n"), mentions);
  }

  private async swap(
    groupJid: string,
    a: string,
    b: string,
  ): Promise<string> {
    const offerA = getPendingConfirmation<TradeOffer>(tradeKey(groupJid, a, b));
    const offerB = getPendingConfirmation<TradeOffer>(tradeKey(groupJid, b, a));
    if (!offerA || !offerB) return "La oferta ya no está.";

    clearPendingConfirmation(tradeKey(groupJid, a, b));
    clearPendingConfirmation(tradeKey(groupJid, b, a));

    const takenA = await this.take(groupJid, a, offerA);
    if (!takenA) {
      return `No se hizo: @${removeLidSuffix(a)} ya no tiene *${label(offerA)}*.`;
    }
    const takenB = await this.take(groupJid, b, offerB);
    if (!takenB) {
      await this.give(groupJid, a, offerA);
      return `No se hizo: @${removeLidSuffix(b)} ya no tiene *${label(offerB)}*.`;
    }

    try {
      await this.give(groupJid, b, offerA);
    } catch {
      await this.give(groupJid, a, offerA);
      await this.give(groupJid, b, offerB);
      return "No se pudo completar el trade.";
    }
    try {
      await this.give(groupJid, a, offerB);
    } catch {
      await this.take(groupJid, b, offerA);
      await this.give(groupJid, a, offerA);
      await this.give(groupJid, b, offerB);
      return "No se pudo completar el trade.";
    }
    return `🤝 @${removeLidSuffix(a)} dio *${label(offerA)}* · @${removeLidSuffix(b)} dio *${label(offerB)}*.`;
  }

  private async cancel(groupJid: string, userJid: string): Promise<void> {
    const rows = this.offersInGroup(groupJid).filter(
      (row) => row.from === userJid || row.to === userJid,
    );
    if (rows.length === 0) {
      await sendMessageToGroup(groupJid, "No tenés ofertas para cancelar.");
      return;
    }
    for (const row of rows) {
      clearPendingConfirmation(tradeKey(groupJid, row.from, row.to));
    }
    await sendMessageToGroup(
      groupJid,
      `@${removeLidSuffix(userJid)} canceló el trade.`,
      [userJid],
    );
  }

  private async take(
    groupJid: string,
    userJid: string,
    offer: TradeOffer,
  ): Promise<User | null> {
    if (isEnchantBookLootId(offer.lootId)) {
      return this.userService.removeEnchantBook(
        groupJid,
        userJid,
        offer.lootId,
        offer.qty,
      );
    }
    return this.userService.removeFishLoot(
      groupJid,
      userJid,
      offer.lootId,
      offer.qty,
    );
  }

  private async give(
    groupJid: string,
    userJid: string,
    offer: TradeOffer,
  ): Promise<void> {
    if (isEnchantBookLootId(offer.lootId)) {
      await this.userService.addEnchantBook(
        groupJid,
        userJid,
        offer.lootId,
        offer.qty,
      );
      return;
    }
    await this.userService.addFishLoot(groupJid, userJid, offer.lootId, offer.qty);
  }
}

function label(offer: TradeOffer): string {
  const loot = getLootByIndex(offer.index);
  return `${loot?.name ?? offer.lootId} x${offer.qty}`;
}
