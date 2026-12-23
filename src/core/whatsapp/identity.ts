import type { proto } from "baileys";
import { TtlCache } from "../../shared/utils/cache/ttl-cache";
import {
  canonicalUserJid,
  learnIdentity,
  participantJid,
  type ParticipantIds,
} from "../../shared/utils/jid/identity-map";
import {
  isGroupJid,
  isLidJid,
  normalizeUserJid,
} from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";

/** Unresolvable LIDs must not query the group metadata on every message. */
const METADATA_RETRY_MS = 5 * 60_000;

export interface IdentityDeps {
  pnForLid: (lid: string) => Promise<string | null | undefined>;
  groupParticipants: (groupJid: string) => Promise<ParticipantIds[]>;
  /** Moves stored data; must go through the race journal for wallets. */
  rekey: (groupJid: string, from: string, to: string) => Promise<void>;
}

/**
 * Turns whatever id WhatsApp sent (LID or phone, with or without device) into
 * the canonical id used in the database, and moves any data still stored
 * under the other id.
 */
export class IdentityResolver {
  private readonly recentLookups = new TtlCache<string, true>({
    ttlMs: METADATA_RETRY_MS,
    maxEntries: 500,
  });

  constructor(private readonly deps: IdentityDeps) {}

  /** Canonical id: phone JID when it can be found, else the LID. */
  async resolve(
    jid: string,
    groupJid?: string,
    opts: { fresh?: boolean } = {},
  ): Promise<string> {
    const known = canonicalUserJid(jid);
    if (!isLidJid(known)) return known;

    try {
      learnIdentity(known, await this.deps.pnForLid(known));
    } catch {
      // Socket not ready: try the group, else keep the LID.
    }

    if (
      isLidJid(canonicalUserJid(known)) &&
      groupJid &&
      isGroupJid(groupJid) &&
      (opts.fresh || !this.recentLookups.has(groupJid))
    ) {
      this.recentLookups.set(groupJid, true);
      try {
        const participants = await this.deps.groupParticipants(groupJid);
        participants.forEach(participantJid);
      } catch (error) {
        logger.warn("[identity] Group metadata lookup failed", {
          groupJid,
          error,
        });
      }
    }

    return canonicalUserJid(known);
  }

  /** `resolve` + moves data stored in the group under the original id. */
  async resolveInGroup(
    jid: string,
    groupJid: string,
    opts: { fresh?: boolean } = {},
  ): Promise<string> {
    const original = normalizeUserJid(jid);
    const canonical = await this.resolve(original, groupJid, opts);
    await this.moveData(groupJid, original, canonical);
    return canonical;
  }

  /** Canonical ids of the people in a `group-participants.update` event. */
  async resolveParticipants(
    participants: readonly ParticipantIds[],
    groupJid: string,
  ): Promise<string[]> {
    const out: string[] = [];
    for (const participant of participants) {
      participantJid(participant);
      out.push(
        await this.resolveInGroup(participant.id, groupJid, { fresh: true }),
      );
    }
    return out;
  }

  /**
   * Copy of a command message whose mentions carry canonical ids, so every
   * command finds the same documents as when that person writes. The original
   * is left alone: its text still says `@<lid>`.
   */
  async withCanonicalMentions<T extends proto.IWebMessageInfo>(
    msg: T,
    groupJid: string,
  ): Promise<T> {
    const extended = msg.message?.extendedTextMessage;
    const context = extended?.contextInfo;
    if (!context) return msg;

    // Replied-to author: learned here so `/id` can translate it.
    if (context.participant) {
      await this.resolveInGroup(context.participant, groupJid);
    }
    if (!context.mentionedJid?.length) return msg;

    const mentionedJid: string[] = [];
    for (const jid of context.mentionedJid) {
      mentionedJid.push(await this.resolveInGroup(jid, groupJid));
    }
    return {
      ...msg,
      message: {
        ...msg.message,
        extendedTextMessage: {
          ...extended,
          contextInfo: { ...context, mentionedJid },
        },
      },
    };
  }

  private async moveData(
    groupJid: string,
    from: string,
    to: string,
  ): Promise<void> {
    if (from === to) return;
    try {
      await this.deps.rekey(groupJid, from, to);
    } catch (error) {
      logger.warn("[identity] Failed to rekey user", { groupJid, error });
    }
  }
}

// Lazy: the client imports the message handlers, which import this module.
async function liveParticipants(groupJid: string): Promise<ParticipantIds[]> {
  const { whatsappClient } = await import("./client");
  const metadata = await whatsappClient.getSocket().groupMetadata(groupJid);
  return metadata.participants ?? [];
}

/**
 * The ids WhatsApp itself uses for these members right now (LIDs in LID
 * groups), for calls such as `groupParticipantsUpdate`.
 */
export async function toParticipantIds(
  groupJid: string,
  jids: string[],
  groupParticipants: IdentityDeps["groupParticipants"] = liveParticipants,
): Promise<string[]> {
  try {
    const byCanonical = new Map(
      (await groupParticipants(groupJid)).map((p) => [participantJid(p), p.id]),
    );
    return jids.map((jid) => byCanonical.get(canonicalUserJid(jid)) ?? jid);
  } catch (error) {
    logger.warn("[identity] Group metadata lookup failed", { groupJid, error });
    return jids;
  }
}
