import { describe, expect, test } from "bun:test";
import type { NativeFlowButton } from "baileys";
import {
  COMMANDS_PER_PAGE,
  globalCommandStates,
  globalConfigPage,
  groupCommandDetail,
  groupCommandStates,
  groupConfigPage,
  pageOfCommand,
  splitPageArg,
} from "./command-config.menu";

const GROUP = { whatsappId: "111@g.us", name: "Grupo de prueba" };
const ids = (buttons: NativeFlowButton[]) =>
  buttons.map((b) => ("id" in b ? b.id : ""));

const COMMANDS = [
  { command: "/ping" },
  { command: "/top", requiresAdmin: true },
  { command: "/ban", requiresAdmin: true, locked: true },
  { command: "/approve", requiresOwner: true, locked: true },
  { command: "/enable", requiresAdmin: true, locked: true },
  { command: "/attack" },
  { command: "/casino", requiresAdmin: true },
];

describe("estado por grupo", () => {
  test("aplica overrides, apagado global y deja afuera owner y /enable", () => {
    const states = groupCommandStates(
      COMMANDS,
      {
        "/ping": { enabled: false },
        "/top": { enabled: true, requiresAdmin: false },
        "/ban": { enabled: true, requiresAdmin: false },
      },
      [
        { command: "/attack", enabled: false },
        { command: "/casino", enabled: false },
      ],
    );
    expect(states.map((s) => s.command)).toEqual([
      "/ping",
      "/top",
      "/ban",
      "/attack",
      "/casino",
    ]);
    expect(states[0]).toMatchObject({ enabled: false, requiresAdmin: false });
    expect(states[1]).toMatchObject({ enabled: true, requiresAdmin: false });
    // Locked: the stored access is ignored, as HandleCommand does.
    expect(states[2]).toMatchObject({ requiresAdmin: true, locked: true });
    expect(states[3]!.globallyDisabled).toBe(true);
    // /casino can't be turned off globally, so a stale record doesn't count.
    expect(states[4]!.globallyDisabled).toBe(false);
  });
});

describe("menú de /groupconfig", () => {
  const states = groupCommandStates(COMMANDS, { "/ping": { enabled: false } }, [
    { command: "/attack", enabled: false },
  ]);

  test("una línea por comando y un botón que abre su detalle", () => {
    const { body, buttons } = groupConfigPage(GROUP, states, 1);
    expect(body).toContain("⚙️ *Comandos · Grupo de prueba* (1/1)");
    expect(body).toContain("🚫 /ping · público");
    expect(body).toContain("✅ /top · admins");
    expect(body).toContain("✅ /ban · admins 🔒");
    expect(body).toContain("⛔ /attack · público");
    expect(ids(buttons)[0]).toBe("cmd:/groupconfig 111@g.us /ping");
    expect(buttons).toHaveLength(states.length);
  });

  test("pagina con anterior/siguiente sin pasar de 10 botones", () => {
    const many = groupCommandStates(
      Array.from({ length: 20 }, (_, i) => ({ command: `/c${i}` })),
      undefined,
      [],
    );
    const first = groupConfigPage(GROUP, many, 1);
    expect(first.body).toContain("(1/3)");
    expect(ids(first.buttons).at(-1)).toBe("cmd:/groupconfig 111@g.us pág 2");
    const middle = groupConfigPage(GROUP, many, 2);
    expect(middle.buttons).toHaveLength(COMMANDS_PER_PAGE + 2);
    expect(groupConfigPage(GROUP, many, 99).body).toContain("(3/3)");
    expect(pageOfCommand(many, "/c9")).toBe(2);
  });

  test("detalle: prender/apagar, cambiar acceso conservando el estado y volver", () => {
    const ping = states.find((s) => s.command === "/ping")!;
    const { body, buttons } = groupCommandDetail(GROUP, ping, states);
    expect(body).toContain("Estado: 🚫 apagado");
    expect(body).toContain("Acceso: 👥 público");
    expect(ids(buttons)).toEqual([
      "cmd:/groupconfig 111@g.us /ping enable",
      "cmd:/groupconfig 111@g.us /ping disable admin",
      "cmd:/groupconfig 111@g.us pág 1",
    ]);
  });

  test("detalle de un bloqueado no ofrece cambiar acceso; uno apagado global ofrece prenderlo", () => {
    const ban = states.find((s) => s.command === "/ban")!;
    expect(ids(groupCommandDetail(GROUP, ban, states).buttons)).toEqual([
      "cmd:/groupconfig 111@g.us /ban disable",
      "cmd:/groupconfig 111@g.us pág 1",
    ]);
    const attack = states.find((s) => s.command === "/attack")!;
    const detail = groupCommandDetail(GROUP, attack, states);
    expect(detail.body).toContain("`/globalenable /attack`");
    expect(ids(detail.buttons)).toContain("cmd:/globalenable /attack");
  });
});

describe("menú global", () => {
  test("lista lo que se puede apagar; cada botón invierte el estado", () => {
    const states = globalCommandStates(COMMANDS, [
      { command: "/attack", enabled: false },
    ]);
    expect(states.map((s) => s.command)).toEqual([
      "/ping",
      "/top",
      "/ban",
      "/attack",
    ]);
    const { body, buttons } = globalConfigPage(states, 1, "⛔ Listo");
    expect(
      body.startsWith("⛔ Listo\n\n🌐 *Comandos en todos los grupos* (1/1)"),
    ).toBe(true);
    expect(body).toContain("⛔ /attack");
    expect(ids(buttons)).toEqual([
      "cmd:/globaldisable /ping",
      "cmd:/globaldisable /top",
      "cmd:/globaldisable /ban",
      "cmd:/globalenable /attack",
    ]);
  });
});

test("splitPageArg", () => {
  expect(splitPageArg(["Familia", "pág", "2"])).toEqual({
    rest: ["Familia"],
    page: 2,
  });
  expect(splitPageArg(["pag", "3"]).page).toBe(3);
  expect(splitPageArg(["2"])).toEqual({ rest: ["2"], page: undefined });
});
