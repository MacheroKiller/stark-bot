import { aliasOfJid } from "../../shared/utils/jid/identity-map";
import {
  isLidJid,
  isPhoneJid,
  normalizeUserJid,
} from "../../shared/utils/jid/jid";

export type PnForLid = (lid: string) => Promise<string | null | undefined>;

/** Every JID one user may be stored under, canonical (phone) first. */
export interface UserIdentities {
  /** Phone JID when WhatsApp knows it, else the JID given. */
  jid: string;
  /** The LID, when it mapped to `jid`. */
  lid?: string;
  /** `jid` and `lid`, to match stored lists keyed by either. */
  all: string[];
}

/**
 * Mentions may arrive as LIDs, but users (and their mute/mimic entries) are
 * rekeyed to the phone JID once they write. Resolve both forms.
 */
export async function resolveUserIdentities(
  jid: string,
  pnForLid: PnForLid,
): Promise<UserIdentities> {
  const target = normalizeUserJid(jid);
  const alias = aliasOfJid(target);
  if (!isLidJid(target)) {
    return alias
      ? { jid: target, lid: alias, all: [target, alias] }
      : { jid: target, all: [target] };
  }

  const pn = alias ?? (await pnForLid(target).catch(() => undefined));
  const phone = pn ? normalizeUserJid(pn) : undefined;
  return phone && isPhoneJid(phone)
    ? { jid: phone, lid: target, all: [phone, target] }
    : { jid: target, all: [target] };
}

/** LID → phone JID through the live socket (lazy: the client imports the registry). */
export async function defaultPnForLid(
  lid: string,
): Promise<string | undefined> {
  try {
    const { whatsappClient } = await import("../whatsapp/client");
    const pn = await whatsappClient
      .getSocket()
      .signalRepository?.lidMapping?.getPNForLID?.(lid);
    return pn ?? undefined;
  } catch {
    return undefined;
  }
}
