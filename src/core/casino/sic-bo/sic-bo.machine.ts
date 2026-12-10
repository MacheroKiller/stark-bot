import { formatCopCurrency } from "../../../shared/utils/currency/format-cop";
import { CasinoBankService } from "../../../database/services/CasinoBankService/casino-bank.service";
import { WalletService } from "../../../database/services/WalletService/wallet.service";
import logger from "../../../shared/utils/logger/logger";
import { removeLidSuffix } from "../../../shared/utils/jid/jid";
import {
  sendImageToGroup,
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
import { rollSicBoDice, sumDice } from "./dice";
import { sicBoBetBook, type SicBoBet } from "./sic-bo.bets";
import { type SicBoDice } from "./sic-bo.evaluate";
import {
  getSicBoOdds,
  payoutAmount,
  profitAmount,
} from "./sic-bo.payouts";
import { renderSicBoPng } from "./sic-bo.render";

const BETTING_MS = 30_000;
const LOCK_MS = 10_000;
const ROUND_MS = BETTING_MS + LOCK_MS;
/** Pause the table if nobody bets for this long. */
const IDLE_MS = 1 * 60_000;

type RoundTimers = {
  closeTimer: ReturnType<typeof setTimeout>;
  rollTimer: ReturnType<typeof setTimeout>;
};

/**
 * In-memory Sic Bo runner per group.
 * 40s rounds: bets open 30s, locked 10s after "No more bets.", then roll/settle.
 * After 1 minute with no bets, suspends until a `/sb` resumes it.
 */
export class SicBoMachine {
  private readonly running = new Set<string>();
  private readonly suspended = new Set<string>();
  private readonly lastBetAt = new Map<string, number>();
  private readonly timers = new Map<string, RoundTimers>();
  private readonly bettingOpen = new Map<string, boolean>();
  private readonly walletService = new WalletService();
  private readonly casinoBankService = new CasinoBankService();

  isRunning(groupJid: string): boolean {
    return this.running.has(groupJid);
  }

  isSuspended(groupJid: string): boolean {
    return this.isRunning(groupJid) && this.suspended.has(groupJid);
  }

  isBettingOpen(groupJid: string): boolean {
    return (
      this.isRunning(groupJid) &&
      !this.suspended.has(groupJid) &&
      this.bettingOpen.get(groupJid) === true
    );
  }

  /** @returns true if started, false if already running */
  start(groupJid: string): boolean {
    if (this.running.has(groupJid)) return false;

    this.running.add(groupJid);
    this.suspended.delete(groupJid);
    this.lastBetAt.set(groupJid, Date.now());
    this.scheduleRound(groupJid);
    logger.info("Sic Bo machine started", { groupJid });
    return true;
  }

  /** @returns true if stopped, false if it was not running */
  stop(groupJid: string): boolean {
    if (!this.running.has(groupJid)) return false;

    this.running.delete(groupJid);
    this.suspended.delete(groupJid);
    this.lastBetAt.delete(groupJid);
    this.clearRoundTimers(groupJid);
    this.bettingOpen.delete(groupJid);
    sicBoBetBook.clearBets(groupJid);
    logger.info("Sic Bo machine stopped", { groupJid });
    return true;
  }

  /** Call after a bet is accepted so the idle timer resets. */
  recordBet(groupJid: string): void {
    if (!this.running.has(groupJid)) return;
    this.lastBetAt.set(groupJid, Date.now());
  }

  /**
   * Wake a suspended table and open a new betting round.
   * @returns true if resumed from suspended.
   */
  resume(groupJid: string): boolean {
    if (!this.running.has(groupJid) || !this.suspended.has(groupJid)) {
      return false;
    }

    this.suspended.delete(groupJid);
    this.lastBetAt.set(groupJid, Date.now());
    this.scheduleRound(groupJid);
    logger.info("Sic Bo machine resumed", { groupJid });
    return true;
  }

  private suspend(groupJid: string): void {
    if (!this.running.has(groupJid) || this.suspended.has(groupJid)) return;

    this.suspended.add(groupJid);
    this.clearRoundTimers(groupJid);
    this.bettingOpen.set(groupJid, false);
    sicBoBetBook.clearBets(groupJid);

    void sendMessageToGroup(
      groupJid,
      "⏸️ Sic Bo paused (no bets for 1 min). Place a `/sb` bet to resume.",
    ).catch((error) => {
      logger.error("Sic Bo pause message failed", { groupJid, error });
    });

    logger.info("Sic Bo machine suspended (idle)", { groupJid });
  }

  private isIdle(groupJid: string): boolean {
    const last = this.lastBetAt.get(groupJid) ?? Date.now();
    return Date.now() - last >= IDLE_MS;
  }

  private scheduleRound(groupJid: string): void {
    if (!this.running.has(groupJid) || this.suspended.has(groupJid)) return;

    if (this.isIdle(groupJid)) {
      this.suspend(groupJid);
      return;
    }

    this.clearRoundTimers(groupJid);
    sicBoBetBook.clearBets(groupJid);
    this.bettingOpen.set(groupJid, true);

    void sendMessageToGroup(groupJid, "Betting is open.").catch((error) => {
      logger.error("Sic Bo betting-open message failed", { groupJid, error });
    });

    const closeTimer = setTimeout(() => {
      if (!this.running.has(groupJid) || this.suspended.has(groupJid)) return;
      this.bettingOpen.set(groupJid, false);
      void sendMessageToGroup(groupJid, "No more bets.").catch((error) => {
        logger.error("Sic Bo no-more-bets message failed", { groupJid, error });
      });
    }, BETTING_MS);

    const rollTimer = setTimeout(() => {
      void this.tick(groupJid).finally(() => {
        if (!this.running.has(groupJid) || this.suspended.has(groupJid)) return;

        if (this.isIdle(groupJid)) {
          this.suspend(groupJid);
          return;
        }

        this.scheduleRound(groupJid);
      });
    }, ROUND_MS);

    this.timers.set(groupJid, { closeTimer, rollTimer });
  }

  private clearRoundTimers(groupJid: string): void {
    const existing = this.timers.get(groupJid);
    if (!existing) return;
    clearTimeout(existing.closeTimer);
    clearTimeout(existing.rollTimer);
    this.timers.delete(groupJid);
  }

  private async tick(groupJid: string): Promise<void> {
    try {
      this.bettingOpen.set(groupJid, false);

      const dice = rollSicBoDice();
      const image = await renderSicBoPng(dice);
      const total = sumDice(dice);
      const bets = sicBoBetBook.getBets(groupJid);
      const { text, mentions } = await this.settleRound(groupJid, dice, bets);

      const caption = [
        `🎲 *Sic Bo* · ${dice.join(" · ")} · total *${total}*`,
        text,
      ].join("\n");

      await sendImageToGroup(groupJid, image, caption, mentions);
      sicBoBetBook.clearBets(groupJid);
    } catch (error) {
      logger.error("Sic Bo tick failed", { groupJid, error });
    }
  }

  private async settleRound(
    groupJid: string,
    dice: SicBoDice,
    bets: SicBoBet[],
  ): Promise<{ text: string; mentions: string[] }> {
    const winnerLines: string[] = [];
    const mentions: string[] = [];

    for (const bet of bets) {
      const odds = getSicBoOdds(bet, dice);
      if (odds == null) {
        casinoWinStreak.recordLoss(groupJid, bet.userJid);
        if (lostStakeSaved(groupJid, bet.userJid)) {
          try {
            await this.casinoBankService.debitForGame("sicBo", bet.amount);
            await this.walletService.credit(groupJid, bet.userJid, bet.amount);
            winnerLines.push(
              `@${removeLidSuffix(bet.userJid)} stake returned ${formatCopCurrency(bet.amount)} (Happy Brownies)`,
            );
            mentions.push(bet.userJid);
          } catch (error) {
            logger.error("Sic Bo Happy Brownies refund failed", {
              groupJid,
              userJid: bet.userJid,
              stake: bet.amount,
              error,
            });
          }
        }
        continue;
      }

      const payout = payoutAmount(bet.amount, odds);
      const profit = profitAmount(bet.amount, odds);
      const perico = drugBuffs.has(groupJid, bet.userJid, "gain_x2");
      const creditedPayout = applyGainMultiplier(payout, perico);
      const creditedProfit = applyGainMultiplier(profit, perico);

      if (payout > 0) {
        try {
          await this.casinoBankService.debitForGame("sicBo", payout);
          await this.walletService.credit(
            groupJid,
            bet.userJid,
            creditedPayout,
          );
        } catch (error) {
          logger.error("Sic Bo payout transfer failed", {
            groupJid,
            userJid: bet.userJid,
            payout: creditedPayout,
            error,
          });
        }
      }

      winnerLines.push(
        perico
          ? `@${removeLidSuffix(bet.userJid)} WIN +${formatCopCurrency(creditedProfit)} (+50% Perico · odds ${odds}:1 · stake ${formatCopCurrency(bet.amount)})`
          : `@${removeLidSuffix(bet.userJid)} WIN +${formatCopCurrency(profit)} (odds ${odds}:1 · stake ${formatCopCurrency(bet.amount)})`,
      );
      mentions.push(bet.userJid);

      try {
        const malfunction = await maybeMachineMalfunction({
          groupJid,
          userJid: bet.userJid,
          gameId: "sicBo",
          wonAmount: creditedProfit,
          walletService: this.walletService,
          casinoBankService: this.casinoBankService,
        });
        if (malfunction) {
          winnerLines.push(formatMachineMalfunctionLine(malfunction));
        }
      } catch (error) {
        logger.error("Sic Bo machine malfunction failed", {
          groupJid,
          userJid: bet.userJid,
          error,
        });
      }

      try {
        const revenge = await maybeCasinoRevenge({
          groupJid,
          userJid: bet.userJid,
          walletService: this.walletService,
          casinoBankService: this.casinoBankService,
        });
        if (revenge) {
          winnerLines.push(formatCasinoRevengeLine(revenge));
        }
      } catch (error) {
        logger.error("Sic Bo casino revenge failed", {
          groupJid,
          userJid: bet.userJid,
          error,
        });
      }
    }

    if (winnerLines.length === 0) {
      return {
        text: "Round settled · no winners.",
        mentions: [],
      };
    }

    return {
      text: ["Round settled", ...winnerLines].join("\n"),
      mentions,
    };
  }
}

/** Shared singleton — one machine process for the whole bot. */
export const sicBoMachine = new SicBoMachine();
