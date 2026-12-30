import type { NativeFlowButton } from "baileys";
import {
  GLOBAL_DISABLE_EXEMPT,
  GROUP_OVERRIDE_EXEMPT,
} from "../../commands/command-access";
import type { CommandOverride } from "../../database/interfaces/group.interface";
import { commandButton, MAX_QUICK_REPLIES } from "../whatsapp/buttons";

/**
 * Menus for `/groupconfig` (one group) and `/globalenable|globaldisable`
 * (every group): paged command lists with their state, and one button per
 * command. Pure: callers pass the registered commands and stored config.
 */

export type ConfigurableCommand = {
  command: string;
  requiresAdmin?: boolean;
  requiresOwner?: boolean;
  locked?: boolean;
};

export type GlobalState = { command: string; enabled: boolean };

/** Leaves room for "⬅️ Anterior" and "Siguiente ➡️". */
export const COMMANDS_PER_PAGE = MAX_QUICK_REPLIES - 2;

export const GROUP_CONFIG_LEGEND =
  "✅ activo · 🚫 apagado · ⛔ apagado en todos · 🔒 acceso fijo";

export interface GroupCommandState {
  command: string;
  enabled: boolean;
  requiresAdmin: boolean;
  /** Access can't be changed (`locked` commands). */
  locked: boolean;
  /** Turned off by `/globaldisable`: wins over the group setting. */
  globallyDisabled: boolean;
}

export interface GroupRef {
  whatsappId: string;
  name?: string;
}

// ---
// Paging
// ---

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / COMMANDS_PER_PAGE));
}

export function clampPage(page: number, total: number): number {
  return Math.min(Math.max(1, Math.trunc(page) || 1), pageCount(total));
}

function pageOf<T>(items: readonly T[], page: number): T[] {
  const start = (page - 1) * COMMANDS_PER_PAGE;
  return items.slice(start, start + COMMANDS_PER_PAGE);
}

/** Page (1-based) where `command` is listed; 1 if it is not. */
export function pageOfCommand(
  states: readonly { command: string }[],
  command: string,
): number {
  const index = states.findIndex((s) => s.command === command);
  return index < 0 ? 1 : Math.floor(index / COMMANDS_PER_PAGE) + 1;
}

function pagerButtons(
  page: number,
  total: number,
  pageCommand: (page: number) => string,
): NativeFlowButton[] {
  const buttons: NativeFlowButton[] = [];
  if (page > 1)
    buttons.push(commandButton("⬅️ Anterior", pageCommand(page - 1)));
  if (page < pageCount(total)) {
    buttons.push(commandButton("Siguiente ➡️", pageCommand(page + 1)));
  }
  return buttons;
}

/** `pág N` (also `pag`, `page`) at the end of the arguments. */
export function splitPageArg(tokens: readonly string[]): {
  rest: string[];
  page: number | undefined;
} {
  const n = tokens.length;
  if (n >= 2 && /^(p[aá]g|page)\.?$/i.test(tokens[n - 2]!)) {
    const page = Number(tokens[n - 1]);
    if (Number.isInteger(page) && page > 0) {
      return { rest: tokens.slice(0, n - 2), page };
    }
  }
  return { rest: [...tokens], page: undefined };
}

// ---
// Group: /groupconfig
// ---

/** Commands a group override can change (owner-only ones ignore overrides). */
export function groupConfigurableCommands<T extends ConfigurableCommand>(
  commands: readonly T[],
): T[] {
  return commands.filter(
    (c) => !c.requiresOwner && !GROUP_OVERRIDE_EXEMPT.includes(c.command),
  );
}

/** What each command looks like in one group (same rules as HandleCommand). */
export function groupCommandStates(
  commands: readonly ConfigurableCommand[],
  overrides: Record<string, CommandOverride> | undefined,
  globals: readonly GlobalState[],
): GroupCommandState[] {
  const globallyOff = new Set(
    globals.filter((g) => !g.enabled).map((g) => g.command),
  );
  return groupConfigurableCommands(commands).map((c) => {
    const override = overrides?.[c.command];
    const locked = c.locked === true;
    return {
      command: c.command,
      enabled: override?.enabled ?? true,
      requiresAdmin: locked
        ? (c.requiresAdmin ?? false)
        : (override?.requiresAdmin ?? c.requiresAdmin ?? false),
      locked,
      globallyDisabled:
        globallyOff.has(c.command) &&
        !GLOBAL_DISABLE_EXEMPT.includes(c.command),
    };
  });
}

function stateIcon(s: GroupCommandState): string {
  if (s.globallyDisabled) return "⛔";
  return s.enabled ? "✅" : "🚫";
}

function accessLabel(s: GroupCommandState): string {
  return `${s.requiresAdmin ? "admins" : "público"}${s.locked ? " 🔒" : ""}`;
}

/** `/groupconfig <jid> …`: buttons always name the group, so they work from DM too. */
function groupConfigCommand(group: GroupRef, rest: string): string {
  return `/groupconfig ${group.whatsappId} ${rest}`;
}

export function groupConfigPage(
  group: GroupRef,
  states: readonly GroupCommandState[],
  rawPage: number,
): { body: string; buttons: NativeFlowButton[] } {
  const page = clampPage(rawPage, states.length);
  const items = pageOf(states, page);
  const body = [
    `⚙️ *Comandos · ${group.name ?? "grupo"}* (${page}/${pageCount(states.length)})`,
    "",
    ...items.map((s) => `${stateIcon(s)} ${s.command} · ${accessLabel(s)}`),
    "",
    "Tocá un comando para cambiarlo.",
    GROUP_CONFIG_LEGEND,
  ].join("\n");
  const buttons = [
    ...items.map((s) =>
      commandButton(
        `${stateIcon(s)} ${s.command}`,
        groupConfigCommand(group, s.command),
      ),
    ),
    ...pagerButtons(page, states.length, (p) =>
      groupConfigCommand(group, `pág ${p}`),
    ),
  ];
  return { body, buttons };
}

/** One command in one group: state, access and the buttons to change them. */
export function groupCommandDetail(
  group: GroupRef,
  state: GroupCommandState,
  states: readonly GroupCommandState[],
): { body: string; buttons: NativeFlowButton[] } {
  const lines = [
    `⚙️ *${state.command}* en *${group.name ?? "grupo"}*`,
    "",
    `Estado: ${state.enabled ? "✅ activo" : "🚫 apagado"}`,
    `Acceso: ${state.requiresAdmin ? "👑 solo admins" : "👥 público"}${state.locked ? " (🔒 fijo)" : ""}`,
  ];
  if (state.globallyDisabled) {
    lines.push(
      "",
      `⛔ Está apagado en todos los grupos: \`/globalenable ${state.command}\``,
    );
  }

  const action = state.enabled ? "enable" : "disable";
  const buttons: NativeFlowButton[] = [
    commandButton(
      state.enabled ? "🚫 Apagar" : "✅ Prender",
      groupConfigCommand(
        group,
        `${state.command} ${state.enabled ? "disable" : "enable"}`,
      ),
    ),
  ];
  if (!state.locked) {
    buttons.push(
      commandButton(
        state.requiresAdmin ? "👥 Hacer público" : "👑 Solo admins",
        groupConfigCommand(
          group,
          `${state.command} ${action} ${state.requiresAdmin ? "public" : "admin"}`,
        ),
      ),
    );
  }
  if (state.globallyDisabled) {
    buttons.push(
      commandButton("⛔ Prender en todos", `/globalenable ${state.command}`),
    );
  }
  buttons.push(
    commandButton(
      "↩️ Volver",
      groupConfigCommand(group, `pág ${pageOfCommand(states, state.command)}`),
    ),
  );
  return { body: lines.join("\n"), buttons };
}

// ---
// Global: /globalenable, /globaldisable
// ---

export interface GlobalCommandState {
  command: string;
  enabled: boolean;
}

/** Commands `/globaldisable` can turn off, with their current state. */
export function globalCommandStates(
  commands: readonly ConfigurableCommand[],
  globals: readonly GlobalState[],
): GlobalCommandState[] {
  const off = new Set(globals.filter((g) => !g.enabled).map((g) => g.command));
  return commands
    .filter((c) => !GLOBAL_DISABLE_EXEMPT.includes(c.command))
    .map((c) => ({ command: c.command, enabled: !off.has(c.command) }));
}

export function globalConfigPage(
  states: readonly GlobalCommandState[],
  rawPage: number,
  notice?: string,
): { body: string; buttons: NativeFlowButton[] } {
  const page = clampPage(rawPage, states.length);
  const items = pageOf(states, page);
  const body = [
    ...(notice ? [notice, ""] : []),
    `🌐 *Comandos en todos los grupos* (${page}/${pageCount(states.length)})`,
    "",
    ...items.map((s) => `${s.enabled ? "✅" : "⛔"} ${s.command}`),
    "",
    "Tocá un comando para prenderlo o apagarlo en todos los grupos.",
  ].join("\n");
  const buttons = [
    ...items.map((s) =>
      commandButton(
        `${s.enabled ? "✅" : "⛔"} ${s.command}`,
        `${s.enabled ? "/globaldisable" : "/globalenable"} ${s.command}`,
      ),
    ),
    ...pagerButtons(page, states.length, (p) => `/globaldisable pág ${p}`),
  ];
  return { body, buttons };
}
