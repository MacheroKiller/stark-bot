import type { CasinoGameId } from "../../database/interfaces/casino-bank.interface";
import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import logger from "../../shared/utils/logger/logger";

/** Small chance that a winning machine pays triple. */
export const MACHINE_MALFUNCTION_CHANCE = 0.05;

/** Total win multiplier when the machine malfunctions. */
export const MACHINE_MALFUNCTION_MULTIPLIER = 3;

export type MachineMalfunctionResult = {
  extra: number;
  totalWon: number;
  balanceAfter: number;
};

export function machineMalfunctionHits(
  rng: () => number = Math.random,
): boolean {
  return rng() < MACHINE_MALFUNCTION_CHANCE;
}

/**
 * Rare win bonus: the machine pays x3 of what was won.
 * The original win is already credited, so this adds the missing 2x.
 */
export async function maybeMachineMalfunction(params: {
  groupJid: string;
  userJid: string;
  gameId: CasinoGameId;
  wonAmount: number;
  walletService?: WalletService;
  casinoBankService?: CasinoBankService;
  rng?: () => number;
}): Promise<MachineMalfunctionResult | null> {
  const wonAmount = Math.floor(params.wonAmount);
  if (!Number.isFinite(wonAmount) || wonAmount <= 0) return null;
  if (!machineMalfunctionHits(params.rng ?? Math.random)) return null;

  const extra = wonAmount * (MACHINE_MALFUNCTION_MULTIPLIER - 1);
  if (extra <= 0) return null;

  const walletService = params.walletService ?? new WalletService();
  const casinoBankService =
    params.casinoBankService ?? new CasinoBankService();

  try {
    await casinoBankService.debitForGame(params.gameId, extra);
  } catch (error) {
    logger.error("Casino malfunction bank debit failed", {
      groupJid: params.groupJid,
      userJid: params.userJid,
      extra,
      error,
    });
    return null;
  }

  try {
    const wallet = await walletService.credit(
      params.groupJid,
      params.userJid,
      extra,
    );
    return {
      extra,
      totalWon: wonAmount * MACHINE_MALFUNCTION_MULTIPLIER,
      balanceAfter: wallet.balance,
    };
  } catch (error) {
    try {
      await casinoBankService.creditFromGame(params.gameId, extra);
    } catch (reverseError) {
      logger.error("Casino malfunction bank reverse failed", {
        groupJid: params.groupJid,
        extra,
        error: reverseError,
      });
    }
    logger.error("Casino malfunction credit failed", {
      groupJid: params.groupJid,
      userJid: params.userJid,
      extra,
      error,
    });
    return null;
  }
}

export function formatMachineMalfunctionLine(
  malfunction: MachineMalfunctionResult,
): string {
  return (
    `🎰 *La máquina se averió* y pagó x3 de lo ganado ` +
    `(*${formatCopCurrency(malfunction.totalWon)}*). ` +
    `Extra: *${formatCopCurrency(malfunction.extra)}*. ` +
    `Balance: *${formatCopCurrency(malfunction.balanceAfter)}*`
  );
}
