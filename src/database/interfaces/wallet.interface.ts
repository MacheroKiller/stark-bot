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
  createdAt: Date;
  updatedAt: Date;
}
