import { downloadMediaMessage, type WAMessage } from "baileys";
import {
  sendImageToGroup,
  sendMessageToGroup,
  sendStickerToGroup,
} from "../whatsapp/send-message";
import { whatsappClient } from "../whatsapp/client";
import {
  lookupMessage,
  lookupName,
  lookupUsername,
  rememberUsername,
} from "../whatsapp/message-cache";
import { TtlCache } from "../../shared/utils/cache/ttl-cache";
import { normalizeUserJid } from "../../shared/utils/jid/jid";
import { QUOTE_CONFIG } from "./quote.config";
import { AvatarService } from "./avatar.service";
import { renderQuotePng } from "./quote.renderer";
import type { QuoteServiceDeps } from "./quote.service";
import { quotePngToStickerWebp } from "./quote.sticker";

/**
 * Production wiring of Quote Stickers to the live Baileys socket. Kept apart
 * from quote.service so the orchestration stays testable without WhatsApp.
 */

let avatarService: AvatarService | null = null;

/** groupJid → (normalized member JID/LID/PN → @username). 10 min, 200 groups. */
const groupUsernameCache = new TtlCache<string, Map<string, string>>({
  ttlMs: 10 * 60_000,
  maxEntries: 200,
});
const groupUsernameInFlight = new Map<string, Promise<Map<string, string>>>();

async function loadGroupUsernames(
  groupJid: string,
): Promise<Map<string, string>> {
  const cached = groupUsernameCache.get(groupJid);
  if (cached) return cached;
  const pending = groupUsernameInFlight.get(groupJid);
  if (pending) return pending;

  const task = (async () => {
    const map = new Map<string, string>();
    try {
      const metadata = await Promise.race([
        whatsappClient.getSocket().groupMetadata(groupJid),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error("Timed out")),
            QUOTE_CONFIG.avatarDownloadTimeoutMs,
          ),
        ),
      ]);
      for (const p of metadata.participants ?? []) {
        const username = p.username?.trim().replace(/^@+/, "");
        if (!username) continue;
        for (const jid of [p.id, p.lid, p.phoneNumber]) {
          if (!jid) continue;
          map.set(normalizeUserJid(jid), username);
          rememberUsername(jid, username);
        }
      }
    } catch {
      // Not a member any more, timeout…: no usernames, cached briefly below.
    }
    groupUsernameCache.set(groupJid, map, map.size ? undefined : 60_000);
    return map;
  })().finally(() => groupUsernameInFlight.delete(groupJid));

  groupUsernameInFlight.set(groupJid, task);
  return task;
}

function getAvatarService(): AvatarService {
  avatarService ??= new AvatarService((jid) =>
    whatsappClient.getSocket().profilePictureUrl(jid, "image"),
  );
  return avatarService;
}

async function downloadQuotedImage(stub: WAMessage): Promise<Buffer> {
  const sock = whatsappClient.getSocket();
  const buffer = await downloadMediaMessage(
    stub,
    "buffer",
    {},
    {
      logger: sock.logger,
      reuploadRequest: sock.updateMediaMessage,
    },
  );
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Empty image");
  }
  return buffer;
}

export function defaultQuoteServiceDeps(): QuoteServiceDeps {
  return {
    extractor: {
      botJids: () => {
        const user = whatsappClient.getSocket().user;
        return [user?.id, user?.lid].filter((j): j is string => Boolean(j));
      },
      botName: () => {
        const user = whatsappClient.getSocket().user;
        return user?.name || user?.notify || undefined;
      },
      lookupName,
      lookupUsername,
      groupUsername: async (groupJid, jid) =>
        (await loadGroupUsernames(groupJid)).get(normalizeUserJid(jid)),
      pnForLid: (lid) =>
        whatsappClient.getSocket().signalRepository.lidMapping.getPNForLID(lid),
      lookupMessage,
      getAvatar: (jid) => getAvatarService().getAvatar(jid),
      downloadImage: downloadQuotedImage,
    },
    render: renderQuotePng,
    toSticker: quotePngToStickerWebp,
    sendSticker: (chatJid, webp, quoted) =>
      sendStickerToGroup(chatJid, webp, quoted),
    sendImage: (chatJid, png, quoted) =>
      sendImageToGroup(chatJid, png, undefined, undefined, {
        quoted,
        mimetype: "image/png",
      }),
    sendText: (chatJid, text, quoted) =>
      sendMessageToGroup(chatJid, text, undefined, quoted),
  };
}
