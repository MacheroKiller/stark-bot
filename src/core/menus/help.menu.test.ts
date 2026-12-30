import { describe, expect, test } from "bun:test";
import {
  buildHelpIndex,
  buildHelpSection,
  buildHelpTopic,
  canViewHelpSection,
  collectCommandVisibility,
  resolveHelpSection,
  resolveHelpTopic,
  type HelpViewer,
} from "./help.menu";

const member: HelpViewer = {
  isAdmin: false,
  isOwner: false,
  casinoEnabled: true,
  hiddenCommands: new Set(),
  commandStatus: new Map(),
};

describe("help menus", () => {
  test("el índice lista secciones y no amontona comandos", () => {
    const text = buildHelpIndex(member);

    expect(text).toContain("*Stark Bot*");
    expect(text).toContain("/help group");
    expect(text).toContain("/help player");
    expect(text).toContain("/help casino");
    expect(text).toContain("/help shop");
    expect(text).toContain("/help fish");
    expect(text).not.toContain("/help grupo");
    expect(text).not.toContain("/help jugador");
    expect(text).not.toContain("/help tienda");
    expect(text).not.toContain("/help admin");
    expect(text).not.toContain("/help owner");
    expect(text).not.toContain("/mute");
    expect(text).toContain("https://github.com/MacheroKiller/stark-bot");
  });

  test("admin y owner ven sus secciones en el índice", () => {
    const text = buildHelpIndex({ ...member, isAdmin: true, isOwner: true });
    expect(text).toContain("/help admin");
    expect(text).toContain("/help owner");
  });

  test("una sección muestra solo sus comandos", () => {
    const text = buildHelpSection("group", member);
    expect(text).toContain("*Grupo*");
    expect(text).toContain("/ping");
    expect(text).toContain("/top");
    expect(text).not.toContain("/cf");
    expect(text).toContain("Volver: `/help`");
  });

  test("la sección de jugador muestra sintaxis en inglés y texto en español", () => {
    const text = buildHelpSection("player", member);
    expect(text).toContain("`/hp @user`");
    expect(text).toContain("vida de otro jugador");
    expect(text).not.toContain("@usuario");
  });

  test("resuelve alias de sección", () => {
    expect(resolveHelpSection("group")).toBe("group");
    expect(resolveHelpSection("player")).toBe("player");
    expect(resolveHelpSection("shop")).toBe("shop");
    expect(resolveHelpSection("grupo")).toBe("group");
    expect(resolveHelpSection("jugador")).toBe("player");
    expect(resolveHelpSection("economia")).toBe("player");
    expect(resolveHelpSection("tienda")).toBe("shop");
    expect(resolveHelpSection("fish")).toBe("fish");
    expect(resolveHelpSection("pesca")).toBe("fish");
    expect(resolveHelpSection("nope")).toBeNull();
  });

  test("oculta secciones restringidas según el rol", () => {
    expect(canViewHelpSection("admin", member)).toBe(false);
    expect(
      canViewHelpSection("owner", {
        isAdmin: true,
        isOwner: false,
        casinoEnabled: true,
      }),
    ).toBe(false);
    expect(
      canViewHelpSection("admin", {
        isAdmin: true,
        isOwner: false,
        casinoEnabled: true,
      }),
    ).toBe(true);
  });

  test("oculta solo casino si el casino está apagado", () => {
    const casinoOff = { ...member, casinoEnabled: false };
    expect(canViewHelpSection("player", casinoOff)).toBe(true);
    expect(canViewHelpSection("casino", casinoOff)).toBe(false);
    expect(canViewHelpSection("shop", casinoOff)).toBe(true);
    expect(canViewHelpSection("fish", casinoOff)).toBe(true);
    expect(canViewHelpSection("group", casinoOff)).toBe(true);

    const index = buildHelpIndex(casinoOff);
    expect(index).toContain("/help player");
    expect(index).not.toContain("/help casino");
    expect(index).toContain("/help shop");
    expect(index).toContain("/help fish");
    expect(index).toContain("/help group");
  });

  test("oculta las drogas de la tienda si /drug está oculto", () => {
    const text = buildHelpSection("shop", {
      ...member,
      casinoEnabled: false,
      hiddenCommands: new Set(["/drug"]),
    });
    expect(text).toContain("/shop drink");
    expect(text).not.toContain("/shop drug");
  });

  test("oculta comandos desactivados a quien no es owner", () => {
    const visibility = collectCommandVisibility({
      isOwner: false,
      group: {
        whatsappId: "g",
        name: "g",
        status: "approved",
        commandOverrides: { "/top": { enabled: false } },
      },
      globalConfigs: [{ command: "/ping", enabled: false }],
      handlers: [
        {
          command: "/ping",
          description: "ping",
          execute: async () => {},
        },
        {
          command: "/top",
          description: "top",
          execute: async () => {},
        },
      ],
    });

    expect(visibility.hiddenCommands.has("/ping")).toBe(true);
    expect(visibility.hiddenCommands.has("/top")).toBe(true);

    const text = buildHelpSection("group", {
      ...member,
      hiddenCommands: visibility.hiddenCommands,
      commandStatus: visibility.commandStatus,
    });
    expect(text).not.toContain("`/ping`");
    expect(text).not.toContain("`/top`");
    expect(text).toContain("`/find`");
  });

  test("el owner ve comandos desactivados con marca", () => {
    const visibility = collectCommandVisibility({
      isOwner: true,
      group: null,
      globalConfigs: [{ command: "/ping", enabled: false }],
      handlers: [
        {
          command: "/ping",
          description: "ping",
          execute: async () => {},
        },
      ],
    });

    expect(visibility.hiddenCommands.has("/ping")).toBe(false);
    expect(visibility.commandStatus.get("/ping")).toContain(
      "desactivado globalmente",
    );

    const text = buildHelpSection("group", {
      ...member,
      isOwner: true,
      hiddenCommands: visibility.hiddenCommands,
      commandStatus: visibility.commandStatus,
    });
    expect(text).toContain("`/ping`");
    expect(text).toContain("desactivado globalmente");
  });

  test("oculta comandos requiresCasino si el casino está apagado", () => {
    const visibility = collectCommandVisibility({
      isOwner: false,
      group: {
        whatsappId: "g",
        name: "g",
        status: "approved",
        casinoEnabled: false,
      },
      globalConfigs: [],
      handlers: [
        {
          command: "/payday",
          description: "payday",
          requiresCasino: true,
          execute: async () => {},
        },
        {
          command: "/ping",
          description: "ping",
          execute: async () => {},
        },
      ],
    });

    expect(visibility.hiddenCommands.has("/payday")).toBe(true);
    expect(visibility.hiddenCommands.has("/ping")).toBe(false);
  });
});

describe("help topics", () => {
  test("cada juego se abre con /help <tema> y sus alias", () => {
    expect(resolveHelpTopic("roulette")).toBe("roulette");
    expect(resolveHelpTopic("ruleta")).toBe("roulette");
    expect(resolveHelpTopic("sic")).toBe("sicbo");
    expect(resolveHelpTopic("bj")).toBe("blackjack");
    expect(resolveHelpTopic("cf")).toBe("coinflip");
    expect(resolveHelpTopic("race")).toBe("race");
    expect(resolveHelpTopic("q")).toBe("quote");
    expect(resolveHelpTopic("nada")).toBeNull();
  });

  test("los temas vuelven a /help, no a comandos viejos", () => {
    for (const topic of [
      "roulette",
      "sicbo",
      "coinflip",
      "blackjack",
      "race",
    ]) {
      const text = buildHelpTopic(topic, member)!;
      expect(text).toContain("/help casino");
      expect(text).not.toContain("rules");
    }
    expect(buildHelpTopic("quote", member)).toContain("/help group");
  });

  test("con el casino apagado los juegos no se muestran", () => {
    const off = { ...member, casinoEnabled: false };
    expect(buildHelpTopic("roulette", off)).toBeNull();
    expect(buildHelpTopic("quote", off)).not.toBeNull();
  });

  test("un comando oculto oculta su tema", () => {
    const hidden = { ...member, hiddenCommands: new Set(["/r"]) };
    expect(buildHelpTopic("roulette", hidden)).toBeNull();
  });

  test("las secciones apuntan a /help <tema>", () => {
    const casino = buildHelpSection("casino", member);
    expect(casino).toContain("/help roulette");
    expect(casino).toContain("/help race");
    expect(casino).not.toContain("rules");
    expect(buildHelpSection("group", member)).toContain("/help quote");
    expect(buildHelpSection("player", member)).not.toContain("/player help");
  });
});
