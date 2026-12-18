import { areJidsSameUser } from "baileys";

/** The bot's own identities (`sock.user`): phone JID (with device) and LID. */
export interface SelfIds {
  id?: string | null;
  lid?: string | null;
}

/** A participant as Baileys reports it in `group-participants.update`. */
export type ParticipantRef =
  | string
  | { id?: string | null; phoneNumber?: string | null; lid?: string | null };

/** True when the bot itself is among `participants` (by phone JID or LID). */
export function includesSelf(
  participants: readonly ParticipantRef[],
  me: SelfIds | null | undefined,
): boolean {
  const mine = [me?.id, me?.lid].filter((jid): jid is string => Boolean(jid));
  if (mine.length === 0) return false;

  return participants.some((participant) => {
    const theirs =
      typeof participant === "string"
        ? [participant]
        : [participant.id, participant.phoneNumber, participant.lid];
    return theirs.some(
      (jid) => jid && mine.some((own) => areJidsSameUser(own, jid)),
    );
  });
}
