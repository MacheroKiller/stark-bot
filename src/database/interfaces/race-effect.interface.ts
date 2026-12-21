import type { RaceEffectKey } from "../../core/casino/race/race.types";

export interface WalletRaceEffect {
  sequence: number;
  accepted: boolean;
}

export interface WalletRaceTransfer extends RaceEffectKey {
  targetWalletId: string;
  amount: number;
  complete: boolean;
}

/** Acknowledge each journal step only after MongoDB has written it to disk. */
export const RACE_WRITE = { writeConcern: { w: 1, j: true } } as const;
