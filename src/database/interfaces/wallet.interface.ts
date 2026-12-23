import type {
  WalletRaceEffect,
  WalletRaceTransfer,
} from "./race-effect.interface";
import type { ObjectId } from "mongodb";

/**
 * Per-user wallet scoped to a WhatsApp group.
 * `balance` is always >= 0 (enforced by WalletService + atomic Mongo updates).
 */
export interface Wallet {
  _id?: ObjectId;
  groupWhatsappId: string;
  whatsappId: string;
  balance: number;
  /** Last successful `/payday` claim (used for once-per-day limit). */
  lastPaydayAt?: Date | null;
  /** Last applied race operation per group lifetime, updated atomically with balance. */
  raceEffects?: Record<string, WalletRaceEffect>;
  raceTransfer?: WalletRaceTransfer;
  createdAt: Date;
  updatedAt: Date;
}
