import type { NativeFlowButton } from "baileys";
import {
  MAX_QUICK_REPLIES,
  commandButton,
  groupCommandButton,
} from "../whatsapp/buttons";
import type {
  Group,
  GroupStatus,
} from "../../database/interfaces/group.interface";

/**
 * Lets the owner point at a group without typing its JID: by its number in
 * `/groups` (stable: registration order), by name (accents and case
 * ignored, a unique fragment is enough) or still by JID.
 */

export type GroupLookup<T> =
  | { ok: true; group: T; index: number }
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "ambiguous"; matches: { group: T; index: number }[] };

type NamedGroup = Pick<Group, "whatsappId" | "name">;

export function normalizeGroupName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param raw - `3`, `#3`, a name or name fragment, or a JID.
 * @param groups - every group, in `/groups` order (see GroupService.findAll).
 */
export function findGroup<T extends NamedGroup>(
  raw: string | undefined,
  groups: readonly T[],
): GroupLookup<T> {
  const query = raw?.trim() ?? "";
  if (!query) return { ok: false, reason: "empty" };

  const indexed = groups.map((group, i) => ({ group, index: i + 1 }));

  if (query.includes("@")) {
    const hit = indexed.find((g) => g.group.whatsappId === query);
    return hit ? { ok: true, ...hit } : { ok: false, reason: "not_found" };
  }

  const number = /^#?(\d+)$/.exec(query);
  if (number) {
    const hit = indexed[Number(number[1]) - 1];
    return hit ? { ok: true, ...hit } : { ok: false, reason: "not_found" };
  }

  const wanted = normalizeGroupName(query);
  const named = indexed.map((g) => ({
    ...g,
    key: normalizeGroupName(g.group.name ?? ""),
  }));

  const exact = named.filter((g) => g.key === wanted);
  const candidates = exact.length
    ? exact
    : named.filter((g) => g.key.includes(wanted));

  if (candidates.length === 1) {
    const [{ group, index }] = candidates as [(typeof candidates)[number]];
    return { ok: true, group, index };
  }
  if (candidates.length === 0) return { ok: false, reason: "not_found" };
  return {
    ok: false,
    reason: "ambiguous",
    matches: candidates.map(({ group, index }) => ({ group, index })),
  };
}

export function groupLookupErrorText(
  lookup: Exclude<GroupLookup<NamedGroup>, { ok: true }>,
  raw: string | undefined,
): string {
  if (lookup.reason === "empty") {
    return "⚠️ Decime qué grupo: su número en `/groups`, su nombre o su JID.";
  }
  if (lookup.reason === "not_found") {
    return `⚠️ No encontré el grupo "${raw?.trim()}". Mirá la lista con \`/groups\`.`;
  }
  return [
    `⚠️ "${raw?.trim()}" coincide con varios grupos, usá el número:`,
    ...lookup.matches.map(({ group, index }) => `${index}. ${group.name}`),
  ].join("\n");
}

export const GROUP_STATUS_LABELS: Record<GroupStatus, string> = {
  pending: "⏳ pendiente",
  approved: "✅ aprobado",
  rejected: "🚫 rechazado",
};

export function isBotEnabled(group: Pick<Group, "botEnabled"> | null | undefined): boolean {
  return group?.botEnabled !== false;
}

export function formatGroupList(
  groups: readonly Group[],
  participating?: ReadonlySet<string>,
): string {
  if (groups.length === 0) return "No hay grupos registrados.";

  const lines = groups.map((group, i) => {
    const tags = [GROUP_STATUS_LABELS[group.status]];
    if (!isBotEnabled(group)) tags.push("💤 bot apagado");
    if (participating && !participating.has(group.whatsappId)) {
      tags.push("🚪 el bot ya no está");
    }
    return `${i + 1}. *${group.name}* · ${tags.join(" · ")}`;
  });

  return [
    `👥 *Grupos (${groups.length})*`,
    "",
    ...lines,
    "",
    "Detalle: `/groups <número|nombre>`",
    "Aprobar/rechazar: `/approve <número|nombre>` · `/reject <número|nombre>`",
  ].join("\n");
}

function formatDate(date: Date | undefined): string | null {
  if (!date) return null;
  return new Date(date).toLocaleString("es-CO", { timeZone: "America/Bogota" });
}

export interface GroupDetailExtras {
  /** Current participant count, when WhatsApp answered. */
  participants?: number;
  /** Whether the bot is still in the group, when known. */
  inGroup?: boolean;
  /** Weekly summary opt-in. */
  summaryEnabled?: boolean;
}

export function formatGroupDetail(
  group: Group,
  index: number,
  extras: GroupDetailExtras = {},
): string {
  const yesNo = (value: boolean) => (value ? "sí" : "no");
  const lines = [
    `👥 *${index}. ${group.name}*`,
    `JID: ${group.whatsappId}`,
    `Estado: ${GROUP_STATUS_LABELS[group.status]}`,
  ];

  const requested = formatDate(group.requestedAt);
  if (requested) lines.push(`Registrado: ${requested}`);
  const resolved = formatDate(group.resolvedAt);
  if (resolved) lines.push(`Resuelto: ${resolved}`);
  if (extras.inGroup !== undefined) {
    lines.push(`Bot en el grupo: ${yesNo(extras.inGroup)}`);
  }
  if (extras.participants !== undefined) {
    lines.push(`Participantes: ${extras.participants}`);
  }

  lines.push(
    "",
    "*Configuración*",
    `Bot: ${isBotEnabled(group) ? "activo" : "💤 apagado"}`,
    `Casino: ${group.casinoEnabled ? "activo" : "apagado"}`,
    `Solo anuncios: ${yesNo(group.isAnnouncementOnly === true)}`,
  );
  if (extras.summaryEnabled !== undefined) {
    lines.push(`Resumen semanal: ${yesNo(extras.summaryEnabled)}`);
  }
  lines.push(
    `Silenciados (/mute): ${group.mutedJids?.length ?? 0}`,
    `Imitados (/mimic): ${group.mimickedJids?.length ?? 0}`,
  );

  const overrides = Object.entries(group.commandOverrides ?? {});
  lines.push("", "*Comandos configurados*");
  if (overrides.length === 0) {
    lines.push("Ninguno (todo por defecto).");
  } else {
    for (const [command, override] of overrides) {
      const access =
        override.requiresAdmin === true
          ? " · solo admins"
          : override.requiresAdmin === false
            ? " · público"
            : "";
      lines.push(`${override.enabled ? "✅" : "🚫"} ${command}${access}`);
    }
  }

  return lines.join("\n");
}

export interface GroupConfigArgs {
  /** Group identifier as typed (may contain spaces); empty = current group. */
  groupQuery: string;
  command: string;
  action: "enable" | "disable";
  /** true = admins only, false = public, undefined = unchanged. */
  requiresAdmin?: boolean;
}

const ADMIN_FLAGS: Record<string, boolean> = {
  requiresadmin: true,
  requireadmin: true,
  admin: true,
  public: false,
  publico: false,
  "público": false,
};

/**
 * `/groupconfig [grupo] /comando enable|disable [admin|public]`.
 * The group part is everything before the first `/word`, so names with
 * spaces work; it can be left out when run inside the target group.
 */
export function parseGroupConfigArgs(message: string): GroupConfigArgs | null {
  const tokens = message.trim().split(/\s+/).slice(1);
  const commandIndex = tokens.findIndex((t) => t.startsWith("/"));
  if (commandIndex < 0) return null;

  const [command, rawAction, rawFlag, ...rest] = tokens.slice(commandIndex);
  const action = rawAction?.toLowerCase();
  if (!command || (action !== "enable" && action !== "disable")) return null;
  if (rest.length > 0) return null;

  let requiresAdmin: boolean | undefined;
  if (rawFlag !== undefined) {
    requiresAdmin = ADMIN_FLAGS[rawFlag.toLowerCase()];
    if (requiresAdmin === undefined) return null;
  }

  return {
    groupQuery: tokens.slice(0, commandIndex).join(" "),
    command: command.toLowerCase(),
    action,
    requiresAdmin,
  };
}

/** Pending groups with their `/groups` number, for `/approve` and `/reject` with no argument. */
export function formatPendingGroups(
  groups: readonly Pick<Group, "whatsappId" | "name" | "status">[],
  command: string,
): string {
  const pending = groups
    .map((group, i) => ({ group, index: i + 1 }))
    .filter(({ group }) => group.status === "pending");

  if (pending.length === 0) return "No hay grupos pendientes.";
  return [
    "⏳ *Grupos pendientes*",
    "",
    ...pending.map(({ group, index }) => `${index}. ${group.name}`),
    "",
    `Uso: \`${command} <número|nombre>\``,
  ].join("\n");
}

/**
 * One button per pending group (at most 10, WhatsApp's limit) that runs
 * `<command> <number>`, e.g. "✅ 3. Familia" → `/approve 3`.
 */
export function pendingGroupButtons(
  groups: readonly Pick<Group, "name" | "status">[],
  command: string,
  icon: string,
): NativeFlowButton[] {
  return groups
    .map((group, i) => ({ group, index: i + 1 }))
    .filter(({ group }) => group.status === "pending")
    .slice(0, MAX_QUICK_REPLIES)
    .map(({ group, index }) =>
      commandButton(`${icon} ${index}. ${group.name}`, `${command} ${index}`),
    );
}

/** `/groups` list: one button per group (first 10) that opens its detail. */
export function groupListButtons(
  groups: readonly Pick<Group, "name">[],
): NativeFlowButton[] {
  return groups
    .slice(0, MAX_QUICK_REPLIES)
    .map((group, i) => commandButton(`${i + 1}. ${group.name}`, `/groups ${i + 1}`));
}

/**
 * Actions under a `/groups <n>` detail (owner, private chat). Group
 * switches use `gcmd:` so they run inside the group itself.
 */
export function groupDetailButtons(
  group: Pick<Group, "whatsappId" | "status" | "botEnabled" | "casinoEnabled">,
  index: number,
): NativeFlowButton[] {
  const buttons: NativeFlowButton[] = [];

  if (group.status !== "approved") {
    buttons.push(commandButton("✅ Aprobar", `/approve ${index}`));
  }
  if (group.status === "pending") {
    buttons.push(commandButton("🚫 Rechazar", `/reject ${index}`));
  }

  if (group.status === "approved") {
    const botOn = isBotEnabled(group);
    buttons.push(
      groupCommandButton(
        botOn ? "💤 Apagar bot" : "✅ Prender bot",
        group.whatsappId,
        botOn ? "/disable bot" : "/enable bot",
      ),
    );
    if (botOn) {
      buttons.push(
        groupCommandButton(
          group.casinoEnabled ? "🎰 Apagar casino" : "🎰 Prender casino",
          group.whatsappId,
          group.casinoEnabled ? "/casino disable" : "/casino enable",
        ),
      );
    }
  }

  buttons.push(commandButton("📋 Lista", "/groups"));
  return buttons;
}
