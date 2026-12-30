import {
  getInteractiveResponse,
  type NativeFlowButton,
  type proto,
} from "baileys";
import { isGroupJid } from "../../shared/utils/jid/jid";

/**
 * Interactive buttons (Baileys native flow). Pure helpers: building,
 * validating and reading button presses. Sending lives in `send-buttons.ts`.
 *
 * WhatsApp limits: up to 10 `quick_reply` buttons, or up to 3 call-to-action
 * buttons (`cta_url`, `cta_copy`, `cta_call`); the two kinds can't be mixed.
 */

export const MAX_QUICK_REPLIES = 10;
export const MAX_CTA_BUTTONS = 3;
/** Longer labels get cut by WhatsApp; trim them ourselves. */
export const MAX_BUTTON_LABEL = 20;

/** A button whose press runs a command, as if the user had typed it. */
const COMMAND_PREFIX = "cmd:";
/**
 * Same, but the command runs in a given group even when pressed in a private
 * chat (e.g. `/reset confirm` from the admin's DM). Format:
 * `gcmd:<groupJid> <command>`.
 */
const GROUP_COMMAND_PREFIX = "gcmd:";

export type ButtonCheck = { ok: true } | { ok: false; reason: string };

export function validateButtons(
  buttons: readonly NativeFlowButton[],
): ButtonCheck {
  if (buttons.length === 0) return { ok: false, reason: "no buttons" };

  const kinds = buttons.map((b) => ("type" in b ? b.type : b.name));
  const quickReplies = kinds.filter((k) => k === "quick_reply").length;
  const ctas = kinds.filter((k) => k.startsWith("cta_")).length;

  if (quickReplies > 0 && ctas > 0) {
    return {
      ok: false,
      reason: "quick replies and call-to-action buttons can't be mixed",
    };
  }
  if (quickReplies > MAX_QUICK_REPLIES) {
    return {
      ok: false,
      reason: `more than ${MAX_QUICK_REPLIES} quick replies`,
    };
  }
  if (ctas > MAX_CTA_BUTTONS) {
    return {
      ok: false,
      reason: `more than ${MAX_CTA_BUTTONS} call-to-action buttons`,
    };
  }
  return { ok: true };
}

/**
 * WhatsApp shows inline code (`/cmd`) literally inside interactive messages,
 * backticks included, so button bodies drop them and keep the plain text.
 * Code blocks (```…```) are left alone.
 */
export function plainButtonText(text: string): string {
  return text.replace(/(?<!`)`([^`\n]+)`(?!`)/g, "$1");
}

export function buttonLabel(text: string): string {
  const chars = Array.from(text.trim());
  return chars.length <= MAX_BUTTON_LABEL
    ? chars.join("")
    : `${chars.slice(0, MAX_BUTTON_LABEL - 1).join("")}…`;
}

/** Quick reply that runs `command` in the chat where it is pressed. */
export function commandButton(text: string, command: string): NativeFlowButton {
  return {
    type: "quick_reply",
    id: `${COMMAND_PREFIX}${command}`,
    text: buttonLabel(text),
  };
}

/** Quick reply that runs `command` in `groupJid`, wherever it is pressed. */
export function groupCommandButton(
  text: string,
  groupJid: string,
  command: string,
): NativeFlowButton {
  return {
    type: "quick_reply",
    id: `${GROUP_COMMAND_PREFIX}${groupJid} ${command}`,
    text: buttonLabel(text),
  };
}

/** Id of the button / list row a message answers, if it is such a reply. */
export function buttonIdFromMessage(
  msg: proto.IWebMessageInfo | null | undefined,
): string | undefined {
  return getInteractiveResponse(msg)?.id;
}

export interface PressedCommand {
  command: string;
  /** Group the command must run in; undefined = the chat it was pressed in. */
  groupJid?: string;
}

/** Decodes a `cmd:` / `gcmd:` button id. Other ids (e.g. `bj:hit`) → null. */
export function parseCommandButtonId(
  id: string | undefined,
): PressedCommand | null {
  if (!id) return null;

  if (id.startsWith(COMMAND_PREFIX)) {
    const command = id.slice(COMMAND_PREFIX.length).trim();
    return command.startsWith("/") ? { command } : null;
  }

  if (id.startsWith(GROUP_COMMAND_PREFIX)) {
    const rest = id.slice(GROUP_COMMAND_PREFIX.length).trim();
    const space = rest.indexOf(" ");
    if (space < 0) return null;
    const groupJid = rest.slice(0, space);
    const command = rest.slice(space + 1).trim();
    if (!isGroupJid(groupJid) || !command.startsWith("/")) return null;
    return { command, groupJid };
  }

  return null;
}

export function pressedCommandFromMessage(
  msg: proto.IWebMessageInfo | null | undefined,
): PressedCommand | null {
  return parseCommandButtonId(buttonIdFromMessage(msg));
}

/** Plain-text version of command buttons, for when buttons can't be sent. */
export function buttonsFallbackText(
  buttons: readonly NativeFlowButton[],
): string {
  const lines = buttons.flatMap((button) => {
    if (!("type" in button) || button.type !== "quick_reply") return [];
    const pressed = parseCommandButtonId(button.id);
    return pressed ? [`• ${button.text}: \`${pressed.command}\``] : [];
  });
  return lines.join("\n");
}
