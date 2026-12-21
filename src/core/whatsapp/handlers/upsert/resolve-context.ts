import type { RaceIdentityService } from "../../../../database/services/RaceService/race.identity";
import type { WAMessage } from "baileys";
import type {
  ContextMessageDTO,
  HandleCommand,
} from "../../../../commands/handle-command";
import { rekeyWhatsappIdentity } from "../../../../database/services/UserService/user-identity";
import type { UserService } from "../../../../database/services/UserService/user.service";
import {
  extractChatJid,
  isGroupJid,
  isLidJid,
  isPhoneJid,
  messageSenderAlt,
  normalizeUserJid,
  preferStableUserJid,
} from "../../../../shared/utils/jid/jid";
import logger from "../../../../shared/utils/logger/logger";
import { rememberOwnerAliases } from "../../../../shared/utils/owner/owner";
import { pressedCommandFromMessage } from "../../buttons";

export interface SenderIdentityDeps {
  raceIdentityService: Pick<RaceIdentityService, "rekeyWallet">;
  mapLidToPhone(lid: string): Promise<string | null | undefined>;
}

export type ResolvedMessage = {
  msg: WAMessage;
  trimmedText: string;
  sender: string;
  isFromGroup: boolean;
  isCommand: boolean;
  context: ContextMessageDTO;
  runsInOtherGroup: boolean;
};

export async function resolveMessageContext(
  msg: WAMessage,
  handleCommand: HandleCommand,
  userService: UserService,
  identity: SenderIdentityDeps,
): Promise<ResolvedMessage | null> {
  const pressed = pressedCommandFromMessage(msg);

  const text =
    pressed?.command ||
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.imageMessage?.caption ||
    msg.message?.videoMessage?.caption ||
    "";

  const trimmedText = text.trim();
  const sender = extractChatJid(msg);
  const isFromGroup = isGroupJid(sender);
  const isCommand = trimmedText.startsWith("/");

  const context = handleCommand.getContext(msg);
  if (!context) return null;

  const runsInOtherGroup = !isFromGroup && Boolean(pressed?.groupJid);
  if (runsInOtherGroup) {
    context.groupJid = pressed!.groupJid!;
    const key = msg.key as { remoteJidAlt?: string };
    const alt = key.remoteJidAlt;
    if (
      alt &&
      !(await userService.findUser(context.groupJid, context.senderJid)) &&
      (await userService.findUser(context.groupJid, alt))
    ) {
      context.senderJid = alt;
    }
  }

  await stabilizeSenderIdentity(msg, context, identity);

  return {
    msg,
    trimmedText,
    sender,
    isFromGroup,
    isCommand,
    context,
    runsInOtherGroup,
  };
}

/**
 * Prefer phone JIDs for persistence. When Baileys flips LID ↔ PN after a
 * reconnect, rekey Mongo docs so fishing inventory / wallets are not "lost".
 */
async function stabilizeSenderIdentity(
  msg: WAMessage,
  context: ContextMessageDTO,
  identity: SenderIdentityDeps,
): Promise<void> {
  const primaryRaw =
    msg.key?.participant ||
    (!isGroupJid(msg.key?.remoteJid ?? "") ? msg.key?.remoteJid : undefined);
  if (!primaryRaw) return;

  const primary = normalizeUserJid(primaryRaw);
  const altRaw = messageSenderAlt(msg);
  const alt = altRaw ? normalizeUserJid(altRaw) : undefined;

  let preferred = preferStableUserJid(primary, alt);

  if (isLidJid(preferred)) {
    const mapped = await tryMapLidToPhone(preferred, identity.mapLidToPhone);
    if (mapped) preferred = mapped;
  }

  // Owners may be configured by LID or phone: keep recognizing them after
  // the sender is switched to the phone JID below.
  rememberOwnerAliases([primary, alt, preferred]);

  const aliases = [primary, alt].filter(
    (j): j is string => Boolean(j) && j !== preferred,
  );

  for (const alias of aliases) {
    try {
      await rekeyWhatsappIdentity(
        context.groupJid,
        alias,
        preferred,
        (group, from, to) =>
          identity.raceIdentityService.rekeyWallet(group, from, to),
      );
    } catch (error) {
      logger.warn("[identity] Failed to rekey sender", {
        groupJid: context.groupJid,
        error,
      });
    }
  }

  context.senderJid = preferred;
}

async function tryMapLidToPhone(
  lid: string,
  map: SenderIdentityDeps["mapLidToPhone"],
): Promise<string | undefined> {
  try {
    const pn = await map(lid);
    if (pn && isPhoneJid(pn)) return normalizeUserJid(pn);
  } catch {
    // Socket not ready — keep LID.
  }
  return undefined;
}
