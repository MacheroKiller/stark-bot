import type { NativeFlowButton } from "baileys";
import logger from "../../shared/utils/logger/logger";
import {
  buttonsFallbackText,
  plainButtonText,
  validateButtons,
} from "./buttons";

export interface SendButtonsOptions {
  /** Main text. */
  body: string;
  footer?: string;
  /** Bold title shown above the body. */
  title?: string;
  buttons: NativeFlowButton[];
  mentions?: string[];
  /** "Typing…" before sending. Default 800 ms; 0 to skip. */
  typingMs?: number;
  /**
   * When the buttons can't be sent, send `body` plus the commands as plain
   * text instead. Default true.
   */
  fallback?: boolean;
}

/**
 * Sends a message with interactive buttons (see `buttons.ts` for limits and
 * for `commandButton`). Never throws.
 *
 * Lives apart from `send-message.ts` on purpose: tests across the suite mock
 * that module with only `sendMessageToGroup`, and that mock leaks between
 * files. The socket and the text fallback are loaded lazily for the same
 * reason (and to keep the client → registry import cycle out of commands).
 *
 * @returns true when WhatsApp accepted the button message.
 */
export async function sendButtons(
  jid: string,
  options: SendButtonsOptions,
): Promise<boolean> {
  const {
    body,
    footer,
    title,
    buttons,
    mentions,
    typingMs = 800,
    fallback = true,
  } = options;

  const check = validateButtons(buttons);
  if (!jid || !body || !check.ok) {
    logger.error(
      `❌ Invalid button message: ${check.ok ? "missing jid or body" : check.reason}`,
    );
    return false;
  }

  try {
    const { whatsappClient } = await import("./client");
    const socket = whatsappClient.getSocket();

    if (typingMs > 0) {
      await socket.presenceSubscribe(jid);
      await socket.sendPresenceUpdate("composing", jid);
      await new Promise((r) => setTimeout(r, typingMs));
      await socket.sendPresenceUpdate("paused", jid);
    }

    await socket.sendMessage(jid, {
      interactive: {
        body: plainButtonText(body),
        footer: footer ? plainButtonText(footer) : undefined,
        header: title ? { title } : undefined,
        nativeFlow: { buttons },
      },
      mentions: mentions ?? [],
    });
    return true;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`❌ Failed to send buttons: ${message}`);

    if (fallback) {
      const commands = buttonsFallbackText(buttons);
      const { sendMessageToGroup } = await import("./send-message");
      await sendMessageToGroup(
        jid,
        commands ? `${body}\n\n${commands}` : body,
        mentions,
      );
    }
    return false;
  }
}
