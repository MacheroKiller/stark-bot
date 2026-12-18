import type { ObjectId } from "mongodb";

export type GroupStatus = "pending" | "approved" | "rejected";

export interface CommandOverride {
  enabled: boolean;
  requiresAdmin?: boolean;
}

export interface Group {
  _id?: ObjectId;
  whatsappId: string;
  name: string;
  status: GroupStatus;
  requestedAt?: Date;
  resolvedAt?: Date;
  resolvedBy?: string;
  commandOverrides?: Record<string, CommandOverride>;
  lastResetAt?: Date;
  isAnnouncementOnly?: boolean;
  casinoEnabled?: boolean; //Casino
  /**
   * `/disable bot` turns every bot feature off in the group (commands,
   * counting, rewards, summaries…) except `/enable bot`. Missing = enabled.
   */
  botEnabled?: boolean;
  /** JIDs whose messages the bot deletes in this group. */
  mutedJids?: string[];
  /** JIDs whose text the bot echoes with vowels replaced by i. */
  mimickedJids?: string[];
  /** Last daily message-ranking payout (once per America/Bogota day). */
  lastRankRewardAt?: Date | null;
  /** Current first place in the message ranking, used to announce changes. */
  messageRankLeaderJid?: string | null;
}
