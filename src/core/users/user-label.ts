import { phoneFromJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { resolveUserIdentities, type PnForLid } from "./user-identities";

export interface UserLabelDeps {
  pnForLid: PnForLid;
  /** WhatsApp display name seen recently (message cache), if any. */
  lookupName: (jid: string) => string | undefined;
}

/**
 * A person as owners can recognise them in an internal notice:
 * "Ana · +573000000001", "Ana (número oculto)" or "+573000000001".
 * A LID alone is never shown as if it were a phone number.
 */
export async function describeUser(
  jid: string,
  deps: UserLabelDeps,
): Promise<string> {
  const ids = await resolveUserIdentities(jid, deps.pnForLid);
  const name = ids.all.map((id) => deps.lookupName(id)).find(Boolean);
  const phone = phoneFromJid(ids.jid);

  if (name && phone) return `${name} · ${phone}`;
  if (phone) return phone;
  if (name) return `${name} (número oculto)`;
  return `usuario con número oculto (LID ${removeLidSuffix(ids.jid)})`;
}
