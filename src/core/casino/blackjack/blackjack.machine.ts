import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import { CasinoBankService } from "../../../database/services/CasinoBankService/casino-bank.service";
import { WalletService } from "../../../database/services/WalletService/wallet.service";
import logger from "../../../shared/utils/logger/logger";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import {
  sendBlackjackTurnButtons,
  sendGifToGroup,
  sendMessageToGroup,
} from "../../whatsapp/send-message";
import {
  applyGainMultiplier,
  drugBuffs,
  lostStakeSaved,
} from "../../player/drug-buffs";
import {
  formatMachineMalfunctionLine,
  maybeMachineMalfunction,
} from "../casino-malfunction";
import {
  casinoWinStreak,
  formatCasinoRevengeLine,
  maybeCasinoRevenge,
} from "../casino-revenge";
import {
  blackjackHandBook,
  type BlackjackHand,
} from "./blackjack.hands";
import {
  blackjackCredit,
  blackjackProfit,
  dealerShouldHit,
  resolveBlackjackOutcome,
  type BlackjackOutcome,
} from "./blackjack.payouts";
import {
  createShoe,
  drawCard,
  formatCard,
  formatCards,
  handValue,
  isBust,
  isNaturalBlackjack,
  shuffleShoe,
  type Card,
} from "./cards";
import {
  renderBlackjackFinalGif,
  renderBlackjackOpeningGif,
} from "./blackjack.render";

const BET_WAIT_MS = 15_000;
const TURN_WAIT_MS = 15_000;
/** Short pause before each dealer card, for suspense. */
const DEAL_DELAY_MS = 1_200;
const GAME_ID = "blackjack" as const;

type Phase = "idle" | "betting" | "playing" | "settling";

type TableState = {
  phase: Phase;
  generation: number;
  deck: Card[];
  dealer: Card[];
  betTimer: ReturnType<typeof setTimeout> | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
  turnIndex: number;
  resolveTurn: ((action: "hit" | "stand" | "timeout") => void) | null;
  closed: boolean;
};

export type BlackjackActionResult =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * In-memory blackjack table per group.
 * Betting stays open until 15s after the last `/bj <amount>`.
 */
export class BlackjackMachine {
  private readonly running = new Set<string>();
  private readonly tables = new Map<string, TableState>();
  private readonly walletService = new WalletService();
  private readonly casinoBankService = new CasinoBankService();

  isRunning(groupJid: string): boolean {
    return this.running.has(groupJid);
  }

  isBettingOpen(groupJid: string): boolean {
    if (!this.isRunning(groupJid)) return false;
    const table = this.tables.get(groupJid);
    return !table || table.phase === "idle" || table.phase === "betting";
  }

  start(groupJid: string): boolean {
    if (this.running.has(groupJid)) return false;
    this.running.add(groupJid);
    this.tables.set(groupJid, this.freshTable());
    logger.info("Blackjack machine started", { groupJid });
    return true;
  }

  stop(groupJid: string): boolean {
    if (!this.running.has(groupJid)) return false;
    const table = this.tables.get(groupJid);
    this.running.delete(groupJid);
    if (table) {
      table.generation += 1;
      table.closed = true;
      this.clearTimers(table);
      table.resolveTurn?.("stand");
      table.resolveTurn = null;
      const openHands = blackjackHandBook.getHands(groupJid).slice();
      blackjackHandBook.clearHands(groupJid);
      void this.refundOpenHands(groupJid, openHands);
    }
    this.tables.delete(groupJid);
    blackjackHandBook.clearHands(groupJid);
    logger.info("Blackjack machine stopped", { groupJid });
    return true;
  }

  async join(
    groupJid: string,
    userJid: string,
    amount: number,
    displayName?: string,
  ): Promise<BlackjackActionResult> {
    if (!this.isRunning(groupJid)) {
      return { ok: false, reason: "la mesa de blackjack no está abierta." };
    }

    let table = this.tables.get(groupJid);
    if (!table) {
      table = this.freshTable();
      this.tables.set(groupJid, table);
    }

    if (table.phase !== "idle" && table.phase !== "betting") {
      return { ok: false, reason: "las apuestas están cerradas." };
    }

    if (blackjackHandBook.hasHand(groupJid, userJid)) {
      return { ok: false, reason: "ya estás en esta ronda." };
    }

    if (table.phase === "idle") {
      table.phase = "betting";
      table.deck = shuffleShoe(createShoe());
      table.dealer = [];
      blackjackHandBook.clearHands(groupJid);
      await sendMessageToGroup(
        groupJid,
        "🃏 Mesa de blackjack abierta. Las apuestas cierran 15 segundos después de la última entrada.",
      );
    }

    const hand: BlackjackHand = {
      userJid,
      amount,
      cards: [drawCard(table.deck), drawCard(table.deck)],
      stood: false,
      busted: false,
      settled: false,
      displayName,
    };
    blackjackHandBook.placeHand(groupJid, hand);

    const blackjack = isNaturalBlackjack(hand.cards);
    await sendMessageToGroup(
      groupJid,
      [
        `🃏 @${removeLidSuffix(userJid)} entra con *${formatCopCurrency(amount)}*`,
        formatCards(hand.cards),
        `Total: *${handValue(hand.cards)}*${blackjack ? " · Blackjack" : ""}`,
      ].join("\n"),
      [userJid],
    );

    this.armBetTimer(groupJid, table);
    return { ok: true };
  }

  hit(groupJid: string, userJid: string): BlackjackActionResult {
    return this.act(groupJid, userJid, "hit");
  }

  stand(groupJid: string, userJid: string): BlackjackActionResult {
    return this.act(groupJid, userJid, "stand");
  }

  private act(
    groupJid: string,
    userJid: string,
    action: "hit" | "stand",
  ): BlackjackActionResult {
    const table = this.tables.get(groupJid);
    if (!this.isRunning(groupJid) || !table || table.phase !== "playing") {
      return { ok: false, reason: "no hay un turno de blackjack en curso." };
    }

    const hand = blackjackHandBook.getHands(groupJid)[table.turnIndex];
    if (!hand || hand.userJid !== userJid || !table.resolveTurn) {
      return { ok: false, reason: "no es tu turno." };
    }

    const resolve = table.resolveTurn;
    table.resolveTurn = null;
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    resolve(action);
    return { ok: true };
  }

  private freshTable(): TableState {
    return {
      phase: "idle",
      generation: 0,
      deck: [],
      dealer: [],
      betTimer: null,
      turnTimer: null,
      turnIndex: 0,
      resolveTurn: null,
      closed: false,
    };
  }

  private clearTimers(table: TableState): void {
    if (table.betTimer) clearTimeout(table.betTimer);
    if (table.turnTimer) clearTimeout(table.turnTimer);
    table.betTimer = null;
    table.turnTimer = null;
  }

  private armBetTimer(groupJid: string, table: TableState): void {
    if (table.betTimer) clearTimeout(table.betTimer);
    const generation = table.generation;
    table.betTimer = setTimeout(() => {
      void this.closeBetting(groupJid, generation);
    }, BET_WAIT_MS);
  }

  private async closeBetting(
    groupJid: string,
    generation: number,
  ): Promise<void> {
    const table = this.tables.get(groupJid);
    if (!table || table.generation !== generation || table.phase !== "betting") {
      return;
    }

    table.phase = "playing";
    table.betTimer = null;

    try {
      await sendMessageToGroup(groupJid, "No hay más apuestas.");

      if (!(await this.pauseForDeal(groupJid, table, generation))) return;
      table.dealer = [drawCard(table.deck)];
      if (!(await this.pauseForDeal(groupJid, table, generation))) return;
      table.dealer.push(drawCard(table.deck));

      try {
        const gif = await renderBlackjackOpeningGif(table.dealer);
        const upcard = table.dealer[1];
        await sendGifToGroup(
          groupJid,
          gif,
          upcard
            ? `🃏 Mesa · carta visible ${formatCard(upcard)}`
            : "🃏 Mesa",
        );
      } catch (error) {
        logger.error("Blackjack opening GIF failed", { groupJid, error });
        const upcard = table.dealer[1];
        await sendMessageToGroup(
          groupJid,
          upcard
            ? `🃏 Mesa · carta boca abajo y ${formatCard(upcard)}`
            : "🃏 Mesa",
        );
      }

      await this.playTurns(groupJid, generation);
    } catch (error) {
      logger.error("Blackjack round failed", { groupJid, error });
      await this.refundOpenHands(groupJid);
      this.resetTable(groupJid);
    }
  }

  private async playTurns(
    groupJid: string,
    generation: number,
  ): Promise<void> {
    const table = this.tables.get(groupJid);
    if (!table || table.generation !== generation) return;

    const hands = blackjackHandBook.getHands(groupJid);
    for (let index = 0; index < hands.length; index++) {
      if (!this.isRunning(groupJid) || table.generation !== generation) return;
      table.turnIndex = index;
      const hand = hands[index]!;

      if (isNaturalBlackjack(hand.cards)) {
        hand.stood = true;
        await sendMessageToGroup(
          groupJid,
          `🃏 @${removeLidSuffix(hand.userJid)} tiene blackjack y no juega turno.`,
          [hand.userJid],
        );
        continue;
      }

      await this.playHand(groupJid, table, hand, generation);
    }

    if (!this.isRunning(groupJid) || table.generation !== generation) return;
    await this.finishDealer(groupJid, table, generation);
  }

  private async playHand(
    groupJid: string,
    table: TableState,
    hand: BlackjackHand,
    generation: number,
  ): Promise<void> {
    while (
      this.isRunning(groupJid) &&
      table.generation === generation &&
      !hand.stood &&
      !hand.busted
    ) {
      await sendMessageToGroup(
        groupJid,
        [
          `@${removeLidSuffix(hand.userJid)} ¿otra carta o te quedas?`,
          `${formatCards(hand.cards)} · total *${handValue(hand.cards)}*`,
          "Tienes 15 segundos.",
        ].join("\n"),
        [hand.userJid],
      );
      const sentButtons = await sendBlackjackTurnButtons(
        groupJid,
        "Elige *Pedir carta* o *Quedarme*.",
      );
      if (!sentButtons) {
        await sendMessageToGroup(
          groupJid,
          "Usa `/bj hit` o `/bj stand`.",
        );
      }

      const action = await this.waitForTurn(table, generation);
      if (!this.isRunning(groupJid) || table.generation !== generation) return;

      if (action === "stand" || action === "timeout") {
        hand.stood = true;
        if (action === "timeout") {
          await sendMessageToGroup(
            groupJid,
            `⏱️ @${removeLidSuffix(hand.userJid)} no respondió y se queda.`,
            [hand.userJid],
          );
        } else {
          await sendMessageToGroup(
            groupJid,
            `@${removeLidSuffix(hand.userJid)} se queda con *${handValue(hand.cards)}*.`,
            [hand.userJid],
          );
        }
        return;
      }

      const previous = [...hand.cards];
      const next = drawCard(table.deck);
      hand.cards.push(next);

      await sendMessageToGroup(
        groupJid,
        [
          `🃏 @${removeLidSuffix(hand.userJid)} pide carta`,
          `Cartas: ${formatCards(previous)}`,
          `Nueva: ${formatCard(next)}`,
          `Total: *${handValue(hand.cards)}*`,
        ].join("\n"),
        [hand.userJid],
      );

      if (isBust(hand.cards)) {
        hand.busted = true;
        await sendMessageToGroup(
          groupJid,
          `💥 @${removeLidSuffix(hand.userJid)} se pasó de 21.`,
          [hand.userJid],
        );
        return;
      }

      if (handValue(hand.cards) === 21) {
        hand.stood = true;
        return;
      }
    }
  }

  private async pauseForDeal(
    groupJid: string,
    table: TableState,
    generation: number,
  ): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, DEAL_DELAY_MS));
    return (
      this.isRunning(groupJid) &&
      table.generation === generation &&
      !table.closed
    );
  }

  private waitForTurn(
    table: TableState,
    generation: number,
  ): Promise<"hit" | "stand" | "timeout"> {
    return new Promise((resolve) => {
      table.resolveTurn = resolve;
      table.turnTimer = setTimeout(() => {
        if (table.generation !== generation || table.resolveTurn !== resolve) {
          return;
        }
        table.resolveTurn = null;
        table.turnTimer = null;
        resolve("timeout");
      }, TURN_WAIT_MS);
    });
  }

  private async finishDealer(
    groupJid: string,
    table: TableState,
    generation: number,
  ): Promise<void> {
    table.phase = "settling";

    if (!(await this.pauseForDeal(groupJid, table, generation))) return;
    await sendMessageToGroup(
      groupJid,
      `🃏 La mesa destapa ${formatCards(table.dealer)} · total *${handValue(table.dealer)}*`,
    );

    while (dealerShouldHit(table.dealer)) {
      if (!(await this.pauseForDeal(groupJid, table, generation))) return;
      const next = drawCard(table.deck);
      table.dealer.push(next);
      await sendMessageToGroup(
        groupJid,
        `🃏 La mesa pide ${formatCard(next)} · total *${handValue(table.dealer)}*`,
      );
    }

    if (!this.isRunning(groupJid) || table.generation !== generation) return;

    const settlement = await this.settle(groupJid, table);
    const caption = [
      `🃏 Mesa final · ${formatCards(table.dealer)} · total *${handValue(table.dealer)}*`,
      settlement.text,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const gif = await renderBlackjackFinalGif(table.dealer);
      await sendGifToGroup(groupJid, gif, caption, settlement.mentions);
    } catch (error) {
      logger.error("Blackjack final GIF failed", { groupJid, error });
      await sendMessageToGroup(groupJid, caption, settlement.mentions);
    }

    if (table.generation === generation) this.resetTable(groupJid);
  }

  private async settle(
    groupJid: string,
    table: TableState,
  ): Promise<{ text: string; mentions: string[] }> {
    if (table.closed) return { text: "", mentions: [] };
    const hands = blackjackHandBook.getHands(groupJid);
    const lines = ["🃏 *Resultado de blackjack*"];
    const mentions: string[] = [];

    for (const hand of hands) {
      if (table.closed) return { text: "", mentions: [] };
      if (hand.settled) continue;
      hand.settled = true;
      const outcome = resolveBlackjackOutcome(hand.cards, table.dealer);
      const line = await this.payHand(groupJid, hand, outcome);
      lines.push(line);
      mentions.push(hand.userJid);
    }

    return { text: lines.join("\n"), mentions };
  }

  private async payHand(
    groupJid: string,
    hand: BlackjackHand,
    outcome: BlackjackOutcome,
  ): Promise<string> {
    const tag = `@${removeLidSuffix(hand.userJid)}`;
    const total = handValue(hand.cards);

    if (outcome === "lose") {
      casinoWinStreak.recordLoss(groupJid, hand.userJid);
      if (lostStakeSaved(groupJid, hand.userJid)) {
        try {
          await this.casinoBankService.debitForGame(GAME_ID, hand.amount);
          await this.walletService.credit(groupJid, hand.userJid, hand.amount);
          return `${tag} pierde con *${total}* · apuesta devuelta ${formatCopCurrency(hand.amount)} (Happy Brownies)`;
        } catch (error) {
          logger.error("Blackjack Happy Brownies refund failed", {
            groupJid,
            userJid: hand.userJid,
            error,
          });
        }
      }
      return `${tag} pierde con *${total}* · ${formatCopCurrency(hand.amount)}`;
    }

    if (outcome === "push") {
      try {
        await this.casinoBankService.debitForGame(GAME_ID, hand.amount);
        await this.walletService.credit(groupJid, hand.userJid, hand.amount);
      } catch (error) {
        logger.error("Blackjack push refund failed", {
          groupJid,
          userJid: hand.userJid,
          error,
        });
      }
      return `${tag} empata con *${total}* · se devuelve ${formatCopCurrency(hand.amount)}`;
    }

    const payout = blackjackCredit(hand.amount, outcome);
    const profit = blackjackProfit(hand.amount, outcome);
    const perico = drugBuffs.has(groupJid, hand.userJid, "gain_x2");
    const creditedPayout = applyGainMultiplier(payout, perico);
    const creditedProfit = applyGainMultiplier(profit, perico);

    try {
      await this.casinoBankService.debitForGame(GAME_ID, payout);
      await this.walletService.credit(groupJid, hand.userJid, creditedPayout);
    } catch (error) {
      logger.error("Blackjack payout transfer failed", {
        groupJid,
        userJid: hand.userJid,
        payout: creditedPayout,
        error,
      });
    }

    const label = outcome === "blackjack" ? "blackjack" : "gana";
    let line = perico
      ? `${tag} ${label} con *${total}* · +${formatCopCurrency(creditedProfit)} (+50% Perico)`
      : `${tag} ${label} con *${total}* · +${formatCopCurrency(profit)}`;

    try {
      const malfunction = await maybeMachineMalfunction({
        groupJid,
        userJid: hand.userJid,
        gameId: GAME_ID,
        wonAmount: creditedProfit,
        walletService: this.walletService,
        casinoBankService: this.casinoBankService,
      });
      if (malfunction) {
        line += `\n${formatMachineMalfunctionLine(malfunction)}`;
      }
    } catch (error) {
      logger.error("Blackjack machine malfunction failed", {
        groupJid,
        userJid: hand.userJid,
        error,
      });
    }

    try {
      const revenge = await maybeCasinoRevenge({
        groupJid,
        userJid: hand.userJid,
        walletService: this.walletService,
        casinoBankService: this.casinoBankService,
      });
      if (revenge) {
        line += `\n${formatCasinoRevengeLine(revenge)}`;
      }
    } catch (error) {
      logger.error("Blackjack casino revenge failed", {
        groupJid,
        userJid: hand.userJid,
        error,
      });
    }

    return line;
  }

  private async refundOpenHands(
    groupJid: string,
    hands = blackjackHandBook.getHands(groupJid),
  ): Promise<void> {
    for (const hand of hands) {
      if (hand.settled) continue;
      hand.settled = true;
      try {
        await this.casinoBankService.debitForGame(GAME_ID, hand.amount);
        await this.walletService.credit(groupJid, hand.userJid, hand.amount);
      } catch (error) {
        logger.error("Blackjack refund failed", {
          groupJid,
          userJid: hand.userJid,
          error,
        });
      }
    }
  }

  private resetTable(groupJid: string): void {
    const table = this.tables.get(groupJid);
    if (!table) return;
    this.clearTimers(table);
    table.phase = "idle";
    table.dealer = [];
    table.deck = [];
    table.turnIndex = 0;
    table.resolveTurn = null;
    blackjackHandBook.clearHands(groupJid);
  }
}

export const blackjackMachine = new BlackjackMachine();
