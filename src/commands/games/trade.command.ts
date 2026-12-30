import type { proto } from "baileys";
import {
  getLootByIndex,
  isEnchantBookLootId,
  ownedFishingStacks,
  ownedLootQty,
  type OwnedFishingStack,
} from "../../core/games/fishing";
import { commandButton, MAX_QUICK_REPLIES } from "../../core/whatsapp/buttons";
import {
  sendButtons,
  type SendButtonsOptions,
} from "../../core/whatsapp/send-buttons";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import type { User } from "../../database/interfaces/user.interface";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { FishingService } from "../../database/services/FishingService/fishing.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import {
  clearPendingConfirmation,
  getPendingConfirmation,
  listPendingConfirmations,
  setPendingConfirmation,
} from "../../shared/utils/pendingConfirmationStore/pendingConfirmationStore";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

const TRADE_TTL_MS = 2 * 60 * 1000;

/** Items per page of the picker; leaves room for "back" and "more". */
const ITEMS_PER_PAGE = MAX_QUICK_REPLIES - 2;
const QUICK_QTYS = [1, 5, 10];

interface TradeOffer {
  /** Ties a button to this exact offer: an old button never takes a new one. */
  id: string;
  lootId: string;
  qty: number;
  index: number;
}

/** Someone choosing with buttons what to offer. */
interface TradeDraft {
  from: string;
  to: string;
}

const USAGE = [
  "*Trade*",
  "",
  "`/trade @user` — elegir con botones qué ofrecer",
  "`/trade @user <n> <qty>` — ofrecer un ítem (no hace falta que te den algo)",
  "`/trade` — ver ofertas",
  "`/trade accept` — recibir lo que te ofrecieron",
  "`/trade cancel` — cancelar o rechazar ofertas",
  "",
  "¿Querés algo a cambio? Esperá a que el otro ofrezca primero.",
  "",
  "Números: `/inventory`",
].join("\n");

function newId(): string {
  return crypto.randomUUID().slice(0, 8);
}

function draftKey(groupJid: string, id: string): string {
  return `tradedraft:${groupJid}:${id}`;
}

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

  constructor(
    private readonly players: PlayerService = new PlayerService(),
    private readonly fishing: FishingService = new FishingService(),
    private readonly buttons: typeof sendButtons = sendButtons,
  ) {}

  async execute(
    message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

    const parts = message.trim().split(/\s+/);
    const sub = parts[1]?.toLowerCase();

    if (!sub) {
      await this.showOffers(groupSender, userSender);
      return;
    }
    if (sub === "accept") {
      await this.accept(groupSender, userSender, parts[2]);
      return;
    }
    if (sub === "cancel") {
      await this.cancel(groupSender, userSender, parts[2]);
      return;
    }
    // The two below are what the buttons run.
    if (sub === "counter") {
      await this.counter(groupSender, userSender, parts[2]);
      return;
    }
    if (sub === "pick") {
      await this.pick(groupSender, userSender, parts.slice(2));
      return;
    }

    await this.offer(parts, groupSender, userSender, msgObj);
  }

  /**
   * Two messages: WhatsApp shows `@mentions` inside button messages as bare
   * numbers, so the people go in a normal message and the buttons follow.
   */
  private async askWithButtons(
    groupJid: string,
    text: string,
    mentions: string[],
    options: Omit<SendButtonsOptions, "mentions">,
  ): Promise<void> {
    await sendMessageToGroup(groupJid, text, mentions);
    await this.buttons(groupJid, { typingMs: 0, ...options });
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
      .filter(
        (row): row is { from: string; to: string; offer: TradeOffer } =>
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
        lines.push(`→ ${who} · ofreciste *${label(mine)}* · falta que acepte`);
      } else if (theirs) {
        lines.push(`← ${who} · ofrece *${label(theirs)}* · \`/trade accept\``);
      }
    }

    const incoming = rows
      .filter((row) => row.to === userJid)
      .slice(0, MAX_QUICK_REPLIES - 1);
    await this.askWithButtons(groupJid, lines.join("\n"), [...partners], {
      body:
        incoming.length > 0 ? "¿Qué ofertas aceptás?" : "Tus ofertas de trade",
      buttons: [
        ...incoming.map(({ offer }) =>
          commandButton(`✅ ${label(offer)}`, `/trade accept ${offer.id}`),
        ),
        commandButton("❌ Cancelar todo", "/trade cancel"),
      ],
    });
  }

  private async offer(
    parts: string[],
    groupJid: string,
    userJid: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    const mentioned =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    if (!mentioned) {
      await sendMessageToGroup(groupJid, USAGE);
      return;
    }
    if (mentioned === userJid) {
      await sendMessageToGroup(groupJid, "No podés tradear con vos mismo.");
      return;
    }

    // `/trade @user` and `/trade @user <n>`: choose the rest with buttons.
    if (parts.length < 4) {
      const draftId = this.startDraft(groupJid, userJid, mentioned);
      await this.pick(groupJid, userJid, [draftId, ...parts.slice(2)]);
      return;
    }

    await this.createOffer(
      groupJid,
      userJid,
      mentioned,
      parts[parts.length - 2],
      parts[parts.length - 1],
    );
  }

  private startDraft(groupJid: string, from: string, to: string): string {
    const id = newId();
    setPendingConfirmation<TradeDraft>(
      draftKey(groupJid, id),
      { from, to },
      TRADE_TTL_MS,
    );
    return id;
  }

  /** "Dar algo a cambio": the receiver picks something for the offerer. */
  private async counter(
    groupJid: string,
    userJid: string,
    offerId: string | undefined,
  ): Promise<void> {
    const row = await this.offerForReceiver(groupJid, userJid, offerId);
    if (!row) return;
    await this.pick(groupJid, userJid, [
      this.startDraft(groupJid, userJid, row.from),
    ]);
  }

  /**
   * Button steps: `<draft>` items → `<draft> <n>` quantity →
   * `<draft> <n> <qty>` offer. `<draft> p<page>` turns the page.
   */
  private async pick(
    groupJid: string,
    userJid: string,
    [draftId = "", step, qty]: string[],
  ): Promise<void> {
    const key = draftKey(groupJid, draftId);
    const draft = getPendingConfirmation<TradeDraft>(key);
    if (!draft) {
      await sendMessageToGroup(
        groupJid,
        "⏳ Ese menú de trade ya venció. Empezá de nuevo con `/trade @user`.",
      );
      return;
    }
    if (draft.from !== userJid) {
      await sendMessageToGroup(
        groupJid,
        `⚠️ @${removeLidSuffix(userJid)} esos botones no son tuyos.`,
        [userJid],
      );
      return;
    }

    if (step && qty) {
      if (await this.createOffer(groupJid, userJid, draft.to, step, qty)) {
        clearPendingConfirmation(key);
      }
      return;
    }

    setPendingConfirmation(key, draft, TRADE_TTL_MS);
    const player = await this.players.findOrCreatePlayer(groupJid, userJid);
    const stacks = ownedFishingStacks(
      player.inventory.fish ?? [],
      player.inventory.enchantBooks ?? [],
    );
    if (stacks.length === 0) {
      await sendMessageToGroup(
        groupJid,
        `🎒 @${removeLidSuffix(userJid)} no tenés nada para tradear. Pescá con \`/fish\`.`,
        [userJid],
      );
      return;
    }

    const page = /^p(\d+)$/.exec(step ?? "")?.[1];
    if (step && !page) {
      const stack = stacks.find((s) => s.index === Number(step));
      if (!stack) {
        await sendMessageToGroup(
          groupJid,
          "No tenés ese ítem. Mirá `/inventory`.",
        );
        return;
      }
      await this.askQuantity(groupJid, draft, draftId, stack);
      return;
    }
    await this.askItem(groupJid, draft, draftId, stacks, Number(page ?? 1));
  }

  private async askItem(
    groupJid: string,
    draft: TradeDraft,
    draftId: string,
    stacks: OwnedFishingStack[],
    requestedPage: number,
  ): Promise<void> {
    const pages = Math.ceil(stacks.length / ITEMS_PER_PAGE);
    const page = Math.min(Math.max(requestedPage, 1), pages);
    const shown = stacks.slice(
      (page - 1) * ITEMS_PER_PAGE,
      page * ITEMS_PER_PAGE,
    );
    const run = `/trade pick ${draftId}`;

    const question = `🎒 @${removeLidSuffix(draft.from)}, ¿qué le das a @${removeLidSuffix(draft.to)}?`;
    await this.askWithButtons(groupJid, question, [draft.from, draft.to], {
      body: shown.map((s) => `*${s.index}.* ${s.name} · x${s.qty}`).join("\n"),
      footer: pages > 1 ? `Página ${page} de ${pages}` : undefined,
      buttons: [
        // Number first: long names are cut and would look the same.
        ...shown.map((s) =>
          commandButton(`${s.index}. ${s.name}`, `${run} ${s.index}`),
        ),
        ...(page > 1
          ? [commandButton("⬅️ Anterior", `${run} p${page - 1}`)]
          : []),
        ...(page < pages
          ? [commandButton("➡️ Más", `${run} p${page + 1}`)]
          : []),
      ],
    });
  }

  private async askQuantity(
    groupJid: string,
    draft: TradeDraft,
    draftId: string,
    stack: OwnedFishingStack,
  ): Promise<void> {
    const run = `/trade pick ${draftId}`;
    const qtys = QUICK_QTYS.filter((qty) => qty < stack.qty);
    const question = `🎒 @${removeLidSuffix(draft.from)}, ¿cuántos le das a @${removeLidSuffix(draft.to)}?`;
    await this.askWithButtons(groupJid, question, [draft.from, draft.to], {
      body: `*${stack.name}* · tenés *${stack.qty}*`,
      footer: "Otra cantidad: /trade @user <n> <qty>",
      buttons: [
        ...qtys.map((qty) =>
          commandButton(`x${qty}`, `${run} ${stack.index} ${qty}`),
        ),
        commandButton(
          `Todo (x${stack.qty})`,
          `${run} ${stack.index} ${stack.qty}`,
        ),
        commandButton("⬅️ Otro ítem", run),
      ],
    });
  }

  /** @returns true when the offer was created. */
  private async createOffer(
    groupJid: string,
    userJid: string,
    toJid: string,
    indexRaw: string | undefined,
    qtyRaw: string | undefined,
  ): Promise<boolean> {
    const index = Number(indexRaw);
    const qty = Number(qtyRaw);
    const loot = getLootByIndex(index);
    if (!loot || !Number.isInteger(index)) {
      await sendMessageToGroup(
        groupJid,
        "Ese número no es un ítem. Mirá `/inventory`.",
      );
      return false;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      await sendMessageToGroup(
        groupJid,
        "La cantidad tiene que ser un entero ≥ 1.",
      );
      return false;
    }

    const player = await this.players.findOrCreatePlayer(groupJid, userJid);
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
      return false;
    }

    const offer: TradeOffer = { id: newId(), lootId: loot.id, qty, index };
    setPendingConfirmation(
      tradeKey(groupJid, userJid, toJid),
      offer,
      TRADE_TTL_MS,
    );

    // Answering an offer renews it, so both sides expire together and nobody
    // ends up giving their item for one that has just expired.
    const theirsKey = tradeKey(groupJid, toJid, userJid);
    const theirs = getPendingConfirmation<TradeOffer>(theirsKey);
    if (theirs) setPendingConfirmation(theirsKey, theirs, TRADE_TTL_MS);

    const from = `@${removeLidSuffix(userJid)}`;
    const to = `@${removeLidSuffix(toJid)}`;
    const text = theirs
      ? `🤝 ${from} ofrece *${label(offer)}* a cambio de *${label(theirs)}*.\n\n${to}, ¿aceptás el cambio?`
      : `🤝 ${from} le ofrece *${label(offer)}* a ${to}, sin tener que dar nada a cambio.\n\n${to}, ¿lo aceptás?`;
    await this.askWithButtons(groupJid, text, [userJid, toJid], {
      body: theirs
        ? `🔁 *${label(offer)}* a cambio de *${label(theirs)}*`
        : `🎁 *${label(offer)}*`,
      footer: "Vence en 2 minutos",
      buttons: [
        commandButton("✅ Aceptar", `/trade accept ${offer.id}`),
        ...(theirs
          ? []
          : [
              commandButton(
                "🔁 Dar algo a cambio",
                `/trade counter ${offer.id}`,
              ),
            ]),
        commandButton("❌ Rechazar", `/trade cancel ${offer.id}`),
      ],
    });
    return true;
  }

  /** The offer with that id if it is for `userJid`; else tells them why not. */
  private async offerForReceiver(
    groupJid: string,
    userJid: string,
    offerId: string | undefined,
  ): Promise<{ from: string; to: string; offer: TradeOffer } | null> {
    const row = this.offersInGroup(groupJid).find(
      (r) => r.offer.id === offerId,
    );
    if (row?.to === userJid) return row;
    await sendMessageToGroup(
      groupJid,
      row
        ? `⚠️ @${removeLidSuffix(userJid)} esa oferta no es para vos.`
        : "⏳ Esa oferta ya no está.",
      [userJid],
    );
    return null;
  }

  /** With an id (buttons) takes that offer; without one, all of them. */
  private async accept(
    groupJid: string,
    userJid: string,
    offerId?: string,
  ): Promise<void> {
    if (offerId) {
      const row = await this.offerForReceiver(groupJid, userJid, offerId);
      if (!row) return;
      const result = await this.swap(groupJid, userJid, row.from);
      await sendMessageToGroup(groupJid, result, [userJid, row.from]);
      return;
    }

    const rows = this.offersInGroup(groupJid);
    // Whoever has an offer waiting can take it; their own offer is optional.
    const ready = rows
      .filter((row) => row.to === userJid)
      .map((row) => row.from);

    if (ready.length === 0) {
      await sendMessageToGroup(
        groupJid,
        rows.some((row) => row.from === userJid)
          ? "Tu oferta la tiene que aceptar el otro con `/trade accept`."
          : "No tenés ofertas de trade.",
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

  /** `accepter` takes the offer of `other` and gives their own, if any. */
  private async swap(
    groupJid: string,
    accepter: string,
    other: string,
  ): Promise<string> {
    const mine = getPendingConfirmation<TradeOffer>(
      tradeKey(groupJid, accepter, other),
    );
    const theirs = getPendingConfirmation<TradeOffer>(
      tradeKey(groupJid, other, accepter),
    );
    if (!theirs) return "La oferta ya no está.";

    clearPendingConfirmation(tradeKey(groupJid, accepter, other));
    clearPendingConfirmation(tradeKey(groupJid, other, accepter));

    const transfers = [
      ...(mine ? [{ from: accepter, to: other, offer: mine }] : []),
      { from: other, to: accepter, offer: theirs },
    ];

    const taken: typeof transfers = [];
    for (const transfer of transfers) {
      if (await this.take(groupJid, transfer.from, transfer.offer)) {
        taken.push(transfer);
        continue;
      }
      for (const t of taken) await this.give(groupJid, t.from, t.offer);
      return `No se hizo: @${removeLidSuffix(transfer.from)} ya no tiene *${label(transfer.offer)}*.`;
    }

    const delivered: typeof transfers = [];
    try {
      for (const transfer of transfers) {
        await this.give(groupJid, transfer.to, transfer.offer);
        delivered.push(transfer);
      }
    } catch {
      for (const t of delivered) await this.take(groupJid, t.to, t.offer);
      for (const t of transfers) await this.give(groupJid, t.from, t.offer);
      return "No se pudo completar el trade.";
    }

    if (!mine) {
      return `🎁 @${removeLidSuffix(other)} le dio *${label(theirs)}* a @${removeLidSuffix(accepter)}.`;
    }
    return `🤝 @${removeLidSuffix(accepter)} dio *${label(mine)}* · @${removeLidSuffix(other)} dio *${label(theirs)}*.`;
  }

  /** Either side can drop an offer; with an id, only the trade it belongs to. */
  private async cancel(
    groupJid: string,
    userJid: string,
    offerId?: string,
  ): Promise<void> {
    const rows = this.offersInGroup(groupJid).filter(
      (row) =>
        (row.from === userJid || row.to === userJid) &&
        (!offerId || row.offer.id === offerId),
    );
    if (rows.length === 0) {
      await sendMessageToGroup(
        groupJid,
        offerId
          ? "⚠️ Esa oferta ya no está o no es tuya."
          : "No tenés ofertas para cancelar.",
      );
      return;
    }
    for (const row of rows) {
      // Both directions: turning down a swap must not leave half of it as a gift.
      clearPendingConfirmation(tradeKey(groupJid, row.from, row.to));
      clearPendingConfirmation(tradeKey(groupJid, row.to, row.from));
    }
    await sendMessageToGroup(
      groupJid,
      `↩️ @${removeLidSuffix(userJid)} canceló el trade.`,
      [userJid],
    );
  }

  private async take(
    groupJid: string,
    userJid: string,
    offer: TradeOffer,
  ): Promise<User | null> {
    if (isEnchantBookLootId(offer.lootId)) {
      return this.fishing.removeEnchantBook(
        groupJid,
        userJid,
        offer.lootId,
        offer.qty,
      );
    }
    return this.fishing.removeFishLoot(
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
      await this.fishing.addEnchantBook(
        groupJid,
        userJid,
        offer.lootId,
        offer.qty,
      );
      return;
    }
    await this.fishing.addFishLoot(groupJid, userJid, offer.lootId, offer.qty);
  }
}

function label(offer: TradeOffer): string {
  const loot = getLootByIndex(offer.index);
  return `${loot?.name ?? offer.lootId} x${offer.qty}`;
}
