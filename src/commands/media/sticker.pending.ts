import {
  clearPendingConfirmation,
  getPendingConfirmation,
  setPendingConfirmation,
} from "../../shared/utils/pendingConfirmationStore/pendingConfirmationStore";

/** How long the bot waits for the follow-up image after /sticker. */
export const STICKER_PENDING_TTL_MS = 120_000;

type StickerPending = { requestedAt: number };

function pendingKey(groupJid: string, senderJid: string): string {
  return `sticker:${groupJid}:${senderJid}`;
}

export function setStickerPending(groupJid: string, senderJid: string): void {
  setPendingConfirmation<StickerPending>(
    pendingKey(groupJid, senderJid),
    { requestedAt: Date.now() },
    STICKER_PENDING_TTL_MS,
  );
}

export function hasStickerPending(
  groupJid: string,
  senderJid: string,
): boolean {
  return (
    getPendingConfirmation<StickerPending>(pendingKey(groupJid, senderJid)) !==
    null
  );
}

export function clearStickerPending(groupJid: string, senderJid: string): void {
  clearPendingConfirmation(pendingKey(groupJid, senderJid));
}
