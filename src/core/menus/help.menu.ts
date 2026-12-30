import type { NativeFlowButton } from "baileys";
import { MAX_QUICK_REPLIES, commandButton } from "../whatsapp/buttons";
import type { CommandHandler } from "../../commands/command.interface";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import type { Group } from "../../database/interfaces/group.interface";
import {
  buildBlackjackHelp,
  buildCoinflipHelp,
  buildRouletteHelp,
  buildSicBoHelp,
} from "../casino/casino.menu";
import { RACE_HELP } from "../casino/race/race";
import { QUOTE_HELP_TEXT } from "../quote/quote.options";
import {
  joinMenu,
  menuCommand,
  menuFooter,
  menuHeading,
  menuTitle,
} from "./menu-format";

export type HelpSectionId =
  "group" | "player" | "casino" | "shop" | "fish" | "admin" | "owner";

export type HelpViewer = {
  isAdmin: boolean;
  isOwner: boolean;
  casinoEnabled: boolean;
  hiddenCommands: ReadonlySet<string>;
  commandStatus: ReadonlyMap<string, string>;
};

type HelpEntry = {
  source: string;
  command: string;
  description: string;
};

type HelpSection = {
  id: HelpSectionId;
  title: string;
  summary: string;
  openCommand: string;
  adminOnly?: boolean;
  ownerOnly?: boolean;
  /** Hidden from /help while the group casino is off. */
  requiresCasino?: boolean;
  blocks: Array<{ heading: string; entries: HelpEntry[] }>;
  footer: string[];
};

const SECTION_ALIASES: Record<string, HelpSectionId> = {
  group: "group",
  grupo: "group",
  player: "player",
  jugador: "player",
  economy: "player",
  economia: "player",
  casino: "casino",
  shop: "shop",
  tienda: "shop",
  fish: "fish",
  pesca: "fish",
  fishing: "fish",
  admin: "admin",
  owner: "owner",
};

const SECTIONS: HelpSection[] = [
  {
    id: "group",
    title: "Grupo",
    summary: "ranking, búsqueda e info",
    openCommand: "/help group",
    blocks: [
      {
        heading: "Comandos",
        entries: [
          {
            source: "/ping",
            command: "/ping",
            description: "comprobar que el bot responde",
          },
          {
            source: "/top",
            command: "/top",
            description: "ranking de mensajes; hay premio diario por puesto",
          },
          {
            source: "/find",
            command: "/find",
            description: "buscar a un usuario",
          },
          {
            source: "/findtop",
            command: "/findtop",
            description: "usuario en una posición del ranking",
          },
          {
            source: "/job",
            command: "/job",
            description: "sitios para buscar trabajo",
          },
          {
            source: "/sticker",
            command: "/sticker",
            description:
              "sticker desde imagen, video o link; también /sticker <link>",
          },
          {
            source: "/q",
            command: "/q",
            description:
              "responder a un mensaje y convertirlo en sticker de cita",
          },
          {
            source: "/q",
            command: "/help quote",
            description: "opciones: dark, light, anonymous, image, reply",
          },
          {
            source: "/bottle",
            command: "/bottle flip",
            description: "girar la botella (inscritos u owner)",
          },
          {
            source: "/bottle",
            command: "/bottle next",
            description: "misma pareja, otra pregunta",
          },
          {
            source: "/help",
            command: "/help",
            description: "volver al índice",
          },
        ],
      },
    ],
    footer: [
      "Premio diario solo si el casino está activo: 1.º $ 1.000, 2.º $ 700, 3.º $ 500, y menos según el puesto.",
      "Volver: `/help`",
    ],
  },
  {
    id: "player",
    title: "Jugador",
    summary: "vida, ataque y dinero",
    openCommand: "/help player",
    blocks: [
      {
        heading: "Estado",
        entries: [
          {
            source: "/player",
            command: "/player",
            description: "tu información: vida, espada, bolsa, pesca, saldo",
          },
          {
            source: "/player",
            command: "/player @user",
            description: "la de otro jugador",
          },
          { source: "/hp", command: "/hp me", description: "tu vida" },
          {
            source: "/hp",
            command: "/hp @user",
            description: "vida de otro jugador",
          },
        ],
      },
      {
        heading: "Combate",
        entries: [
          {
            source: "/attack",
            command: "/attack @user",
            description: "atacar; si deja sin vida, roba todo el dinero",
          },
        ],
      },
      {
        heading: "Dinero",
        entries: [
          { source: "/balance", command: "/balance", description: "tu saldo" },
          {
            source: "/balance",
            command: "/balance @user",
            description: "saldo de otro jugador",
          },
          {
            source: "/balance",
            command: "/balance top",
            description: "los 3 más ricos",
          },
          {
            source: "/payday",
            command: "/payday",
            description: `cobrar ${formatCopCurrency(500)} una vez al día`,
          },
        ],
      },
      {
        heading: "Bolsa",
        entries: [
          {
            source: "/drink",
            command: "/drink <1-5>",
            description: "beber un licor",
          },
          {
            source: "/drug",
            command: "/drug <1-4>",
            description: "usar una droga",
          },
        ],
      },
    ],
    footer: ["Tienda: `/shop`", "Volver: `/help`"],
  },
  {
    id: "casino",
    title: "Casino",
    summary: "juegos y apuestas",
    openCommand: "/help casino",
    requiresCasino: true,
    blocks: [
      {
        heading: "Juegos",
        entries: [
          {
            source: "/cf",
            command: "/cf head|tail <amount>",
            description: "coinflip, siempre activo",
          },
          {
            source: "/sb",
            command: "/sb <bet> <amount>",
            description: "apostar en Sic Bo",
          },
          {
            source: "/r",
            command: "/r <bet> <amount>",
            description: "apostar en ruleta",
          },
          {
            source: "/bj",
            command: "/bj <amount>",
            description: "entrar a una ronda de blackjack",
          },
          {
            source: "/race",
            command: "/race",
            description: "iniciar o consultar una carrera de caballos",
          },
        ],
      },
      {
        heading: "Reglas",
        entries: [
          {
            source: "/cf",
            command: "/help coinflip",
            description: "coinflip",
          },
          { source: "/sb", command: "/help sicbo", description: "Sic Bo" },
          { source: "/r", command: "/help roulette", description: "ruleta" },
          {
            source: "/bj",
            command: "/help blackjack",
            description: "blackjack",
          },
          {
            source: "/race",
            command: "/help race",
            description: "carreras de caballos",
          },
        ],
      },
      {
        heading: "Dinero",
        entries: [
          { source: "/balance", command: "/balance", description: "tu saldo" },
          {
            source: "/balance",
            command: "/balance @user",
            description: "saldo de otro jugador",
          },
          {
            source: "/payday",
            command: "/payday",
            description: `cobrar ${formatCopCurrency(500)} una vez al día`,
          },
        ],
      },
    ],
    footer: ["Mesas: `/help admin`", "Volver: `/help`"],
  },
  {
    id: "shop",
    title: "Tienda",
    summary: "bebidas, espadas y lujos",
    openCommand: "/help shop",
    blocks: [
      {
        heading: "Categorías",
        entries: [
          {
            source: "/shop",
            command: "/shop",
            description: "menú de la tienda",
          },
          {
            source: "/shop",
            command: "/shop drink",
            description: "licores curativos",
          },
          {
            source: "/drug",
            command: "/shop drug",
            description: "drogas y efectos",
          },
          {
            source: "/shop",
            command: "/shop sword",
            description: "espadas de tu nivel",
          },
          {
            source: "/shop",
            command: "/shop luxury",
            description: "lujos que no se roban",
          },
        ],
      },
    ],
    footer: [
      "Compra y venta están en cada categoría.",
      "Pesca: `/help fish`",
      "Volver: `/help`",
    ],
  },
  {
    id: "fish",
    title: "Pesca",
    summary: "caña, botín, dinero y XP",
    openCommand: "/help fish",
    blocks: [
      {
        heading: "Pesca",
        entries: [
          {
            source: "/fish",
            command: "/fish",
            description: "lanzar la caña (cooldown 45 s)",
          },
          {
            source: "/anvil",
            command: "/anvil luck|lure <1-3>",
            description: "aplicar ese libro a la caña (yunque + libro + XP)",
          },
          {
            source: "/anvil",
            command: "/anvil combine luck|lure <1-2>",
            description: "unir 2 libros iguales en uno mejor",
          },
          {
            source: "/fish",
            command: "/shop fish",
            description: "cañas, yunque y venta de pesca",
          },
          {
            source: "/fish",
            command: "/shop buy fish rod <1-6>",
            description: "comprar y equipar caña",
          },
          {
            source: "/fish",
            command: "/shop buy fish anvil",
            description: "comprar yunque",
          },
          {
            source: "/fish",
            command: "/shop sell fish <n|all>",
            description: "vender botín",
          },
          {
            source: "/inventory",
            command: "/inventory",
            description: "tus ítems de pesca, número y cantidad",
          },
          {
            source: "/trade",
            command: "/trade @user",
            description: "elegir con botones qué ofrecer",
          },
          {
            source: "/trade",
            command: "/trade @user <n> <qty>",
            description: "ofrecer o regalar un ítem",
          },
          {
            source: "/trade",
            command: "/trade accept",
            description: "recibir lo que te ofrecieron",
          },
          {
            source: "/trade",
            command: "/trade cancel",
            description: "cancelar tus ofertas",
          },
        ],
      },
      {
        heading: "Dinero",
        entries: [
          { source: "/balance", command: "/balance", description: "tu saldo" },
          {
            source: "/balance",
            command: "/balance @user",
            description: "saldo de otro jugador",
          },
          {
            source: "/balance",
            command: "/balance top",
            description: "los 3 más ricos",
          },
          {
            source: "/payday",
            command: "/payday",
            description: `cobrar ${formatCopCurrency(500)} una vez al día`,
          },
        ],
      },
    ],
    footer: ["Disponible para todos (no requiere casino).", "Volver: `/help`"],
  },
  {
    id: "admin",
    title: "Admin",
    summary: "moderación y mesas",
    openCommand: "/help admin",
    adminOnly: true,
    blocks: [
      {
        heading: "Moderación",
        entries: [
          {
            source: "/ban",
            command: "/ban @user",
            description: "expulsar del grupo",
          },
          {
            source: "/mute",
            command: "/mute @user",
            description: "borrar sus mensajes",
          },
          {
            source: "/unmute",
            command: "/unmute @user",
            description: "dejar de borrar sus mensajes",
          },
          {
            source: "/mimic",
            command: "/mimic @user",
            description: "repetir su texto con vocales en i",
          },
          {
            source: "/unmimic",
            command: "/unmimic @user",
            description: "dejar de imitarlo",
          },
          {
            source: "/purge",
            command: "/purge",
            description: "sacar a quien tiene pocos mensajes",
          },
          {
            source: "/reset",
            command: "/reset",
            description: "reiniciar el contador de mensajes",
          },
          {
            source: "/setmessage",
            command: "/setmessage @user <number>",
            description: "fijar el contador de mensajes",
          },
          {
            source: "/invoke",
            command: "/invoke @usuario",
            description: "iniciar llamada de voz a un usuario",
          },
          {
            source: "/id",
            command: "/id @user",
            description: "datos del usuario, por privado",
          },
        ],
      },
      {
        heading: "Bot",
        entries: [
          {
            source: "/disable",
            command: "/disable bot",
            description: "apagar todas las funciones del bot en el grupo",
          },
          {
            source: "/enable",
            command: "/enable bot",
            description: "volver a prender el bot",
          },
        ],
      },
      {
        heading: "Mesas",
        entries: [
          {
            source: "/casino",
            command: "/casino enable|disable",
            description:
              "activar o apagar el casino (no reinicia saldos ni pesca)",
          },
          {
            source: "/casino",
            command: "/casino balance",
            description: "banco global y resultado por juego",
          },
          {
            source: "/casino",
            command: "/casino sic bo enable|disable",
            description: "abrir o cerrar Sic Bo",
          },
          {
            source: "/casino",
            command: "/casino roulette enable|disable",
            description: "abrir o cerrar ruleta",
          },
          {
            source: "/casino",
            command: "/casino blackjack enable|disable",
            description: "abrir o cerrar blackjack",
          },
        ],
      },
    ],
    footer: ["Volver: `/help`"],
  },
  {
    id: "owner",
    title: "Owner",
    summary: "grupos, comandos y banco",
    openCommand: "/help owner",
    ownerOnly: true,
    blocks: [
      {
        heading: "Grupos",
        entries: [
          {
            source: "/groups",
            command: "/groups [número|nombre]",
            description: "lista de grupos o detalle de uno (privado)",
          },
          {
            source: "/approve",
            command: "/approve [número|nombre]",
            description:
              "aprobar un grupo pendiente (sin nada: ver pendientes)",
          },
          {
            source: "/reject",
            command: "/reject [número|nombre]",
            description: "rechazar un grupo pendiente",
          },
          {
            source: "/groupconfig",
            command:
              "/groupconfig [grupo] /comando enable|disable [admin|public]",
            description: "configurar un comando del grupo",
          },
        ],
      },
      {
        heading: "Comandos",
        entries: [
          {
            source: "/globaldisable",
            command: "/globaldisable <command>",
            description: "desactivar un comando en todos los grupos",
          },
          {
            source: "/globalenable",
            command: "/globalenable <command>",
            description: "activar un comando en todos los grupos",
          },
          {
            source: "/setsummaryprompt",
            command: "/setsummaryprompt @<jid> <text>",
            description: "prompt del resumen semanal",
          },
          {
            source: "/ia",
            command: "/ia <pregunta>",
            description: "preguntar a la IA configurada",
          },
          {
            source: "/bottle",
            command: "/bottle play @a @b …",
            description: "armar juego de la botella (`me` para anotarte)",
          },
          {
            source: "/bottle",
            command: "/bottle add @a …",
            description: "sumar jugadores a la partida",
          },
          {
            source: "/bottle",
            command: "/bottle kick @a …",
            description: "sacar jugadores de la partida",
          },
          {
            source: "/bottle",
            command: "/bottle stop",
            description: "terminar juego de la botella",
          },
        ],
      },
      {
        heading: "Economía",
        entries: [
          {
            source: "/pay",
            command: "/pay @user <amount>",
            description: "acreditar saldo",
          },
          {
            source: "/pay",
            command: "/pay me <amount>",
            description: "acreditarte saldo",
          },
          {
            source: "/give",
            command: "/give @user xp <n>",
            description: "dar XP de pesca",
          },
          {
            source: "/give",
            command: "/give @user fish <n> [qty]",
            description: "dar un ítem del catálogo de pesca",
          },
          {
            source: "/give",
            command: "/give @user book luck|lure <1-3> [qty]",
            description: "dar libros de encantamiento",
          },
          {
            source: "/give",
            command: "/give @user rod <1-6> [luck 0-3] [lure 0-3]",
            description: "dar una caña, también ya encantada",
          },
          {
            source: "/give",
            command: "/give @user anvil",
            description: "dar el yunque",
          },
        ],
      },
    ],
    footer: ["Volver: `/help`"],
  },
];

type HelpTopic = {
  /** Command whose visibility (hidden, disabled) the topic follows. */
  source: string;
  requiresCasino?: boolean;
  build: () => string;
};

/** Per-game help, also opened with `/help <topic>`. */
const TOPICS: Record<string, HelpTopic> = {
  coinflip: { source: "/cf", requiresCasino: true, build: buildCoinflipHelp },
  sicbo: { source: "/sb", requiresCasino: true, build: buildSicBoHelp },
  roulette: { source: "/r", requiresCasino: true, build: buildRouletteHelp },
  blackjack: { source: "/bj", requiresCasino: true, build: buildBlackjackHelp },
  race: {
    source: "/race",
    requiresCasino: true,
    build: () => joinMenu([RACE_HELP, menuFooter("Volver: `/help casino`")]),
  },
  quote: {
    source: "/q",
    build: () =>
      joinMenu([QUOTE_HELP_TEXT, menuFooter("Volver: `/help group`")]),
  },
};

const TOPIC_ALIASES: Record<string, string> = {
  coinflip: "coinflip",
  cf: "coinflip",
  moneda: "coinflip",
  sicbo: "sicbo",
  sic: "sicbo",
  sb: "sicbo",
  roulette: "roulette",
  ruleta: "roulette",
  r: "roulette",
  blackjack: "blackjack",
  bj: "blackjack",
  race: "race",
  carrera: "race",
  carreras: "race",
  quote: "quote",
  q: "quote",
  cita: "quote",
};

/** A per-game help topic (`/help roulette`), or `null`. */
export function resolveHelpTopic(raw: string | undefined): string | null {
  if (!raw) return null;
  return TOPIC_ALIASES[raw] ?? null;
}

/**
 * The topic's text, or `null` when the viewer cannot use it here (casino
 * off, command hidden): then it reads like an unknown section.
 */
export function buildHelpTopic(
  topicId: string,
  viewer: HelpViewer,
): string | null {
  const topic = TOPICS[topicId];
  if (!topic) return null;
  if (topic.requiresCasino && !viewer.casinoEnabled) return null;
  if (viewer.hiddenCommands.has(topic.source)) return null;
  return topic.build();
}

export function resolveHelpSection(
  raw: string | undefined,
): HelpSectionId | null {
  if (!raw) return null;
  return SECTION_ALIASES[raw] ?? null;
}

export function canViewHelpSection(
  sectionId: HelpSectionId,
  viewer: Pick<HelpViewer, "isAdmin" | "isOwner" | "casinoEnabled">,
): boolean {
  const section = SECTIONS.find((item) => item.id === sectionId);
  if (!section) return false;
  if (section.requiresCasino && !viewer.casinoEnabled) return false;
  if (section.ownerOnly && !viewer.isOwner) return false;
  if (section.adminOnly && !viewer.isAdmin && !viewer.isOwner) return false;
  return true;
}

export function collectCommandVisibility(opts: {
  isOwner: boolean;
  group: Group | null;
  globalConfigs: Array<{ command: string; enabled: boolean }>;
  handlers: readonly CommandHandler[];
}): { hiddenCommands: Set<string>; commandStatus: Map<string, string> } {
  const hiddenCommands = new Set<string>();
  const commandStatus = new Map<string, string>();
  const globalConfigMap = new Map(
    opts.globalConfigs.map((config) => [config.command, config]),
  );

  const casinoEnabled = opts.group?.casinoEnabled === true;

  for (const handler of opts.handlers) {
    if (handler.requiresOwner) continue;

    if (handler.requiresCasino && !casinoEnabled) {
      hiddenCommands.add(handler.command);
      continue;
    }

    const globalConfig = globalConfigMap.get(handler.command);
    const globallyDisabled = Boolean(globalConfig && !globalConfig.enabled);
    const override = opts.group?.commandOverrides?.[handler.command];
    const groupDisabled = Boolean(override && !override.enabled);

    if ((globallyDisabled || groupDisabled) && !opts.isOwner) {
      hiddenCommands.add(handler.command);
      continue;
    }

    if (globallyDisabled) {
      commandStatus.set(handler.command, " · desactivado globalmente");
    } else if (groupDisabled) {
      commandStatus.set(handler.command, " · desactivado en este grupo");
    }
  }

  return { hiddenCommands, commandStatus };
}

function visibleSections(viewer: HelpViewer): HelpSection[] {
  return SECTIONS.filter((section) => canViewHelpSection(section.id, viewer));
}

function formatEntry(entry: HelpEntry, viewer: HelpViewer): string | null {
  if (viewer.hiddenCommands.has(entry.source)) return null;
  const status = viewer.commandStatus.get(entry.source) ?? "";
  return menuCommand(entry.command, entry.description, status);
}

/** One button per section the viewer can open (at most 10, WhatsApp's limit). */
export function helpIndexButtons(viewer: HelpViewer): NativeFlowButton[] {
  return visibleSections(viewer)
    .slice(0, MAX_QUICK_REPLIES)
    .map((section) => commandButton(section.title, section.openCommand));
}

export function buildHelpIndex(viewer: HelpViewer): string {
  const blocks: Array<string | string[]> = [
    menuTitle("Stark Bot"),
    "Elige una sección:",
  ];

  for (const section of visibleSections(viewer)) {
    blocks.push([
      menuHeading(section.title),
      menuCommand(section.openCommand, section.summary),
    ]);
  }

  blocks.push(
    menuFooter(
      "_Ads:_",
      "_Give me a star_",
      "https://github.com/MacheroKiller/stark-bot",
    ),
  );

  return joinMenu(blocks);
}

export function buildHelpSection(
  sectionId: HelpSectionId,
  viewer: HelpViewer,
): string {
  const section = SECTIONS.find((item) => item.id === sectionId);
  if (!section) return buildHelpIndex(viewer);

  const blocks: Array<string | string[]> = [menuTitle(section.title)];
  let shown = 0;

  for (const block of section.blocks) {
    const lines = block.entries
      .map((entry) => formatEntry(entry, viewer))
      .filter((line): line is string => line !== null);
    if (lines.length === 0) continue;
    shown += lines.length;
    blocks.push([menuHeading(block.heading), ...lines]);
  }

  if (shown === 0) {
    blocks.push("No hay comandos disponibles en esta sección.");
  }

  const footer = section.footer.filter((line) => {
    if (line.includes("/help admin")) {
      return viewer.isAdmin || viewer.isOwner;
    }
    return true;
  });

  if (section.id === "casino" && viewer.isOwner) {
    footer.splice(footer.length - 1, 0, "Owner: `/help owner`");
  }

  blocks.push(menuFooter(...footer));
  return joinMenu(blocks);
}

export function buildUnknownHelpSection(viewer: HelpViewer): string {
  return joinMenu(["No reconozco esa sección.", buildHelpIndex(viewer)]);
}

export function buildDeniedHelpSection(
  sectionId: HelpSectionId,
  viewer: HelpViewer,
): string {
  const reason =
    sectionId === "owner"
      ? "Esa sección es solo para el owner."
      : "Esa sección es solo para administradores.";
  return joinMenu([reason, buildHelpIndex(viewer)]);
}
