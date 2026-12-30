import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Group } from "../../database/interfaces/group.interface";
import type { SendButtonsOptions } from "../../core/whatsapp/send-buttons";
import {
  GroupConfigCommand,
  parseGroupConfigRequest,
  type GroupConfigDeps,
} from "./groupConfig.command";

const GROUP = "111@g.us";
const DM = "100000000001@s.whatsapp.net";

let group: Group;
let texts: { jid: string; text: string }[];
let menus: { jid: string; options: SendButtonsOptions }[];
let deps: GroupConfigDeps;

const ids = () => menus[0]!.options.buttons.map((b) => ("id" in b ? b.id : ""));

beforeEach(() => {
  group = { whatsappId: GROUP, name: "Grupo de prueba", status: "approved" };
  texts = [];
  menus = [];
  deps = {
    groupService: {
      findByWhatsappId: mock(async () => group),
      findAll: mock(async () => [group]),
      setCommandOverride: mock(async () => null),
    } as unknown as GroupConfigDeps["groupService"],
    globalConfigs: { findAll: async () => [] } as never,
    commands: async () => [
      { command: "/ping" },
      { command: "/top", requiresAdmin: true },
      { command: "/ban", requiresAdmin: true, locked: true },
      { command: "/approve", requiresOwner: true, locked: true },
      { command: "/enable", requiresAdmin: true, locked: true },
    ],
    send: mock(async (jid: string, text: string) => {
      texts.push({ jid, text });
    }),
    sendButtons: mock(async (jid: string, options: SendButtonsOptions) => {
      menus.push({ jid, options });
    }),
  };
});

describe("parseGroupConfigRequest", () => {
  test("menú, página, detalle y cambio", () => {
    expect(parseGroupConfigRequest("/groupconfig")).toEqual({
      kind: "menu",
      groupQuery: "",
      page: 1,
    });
    expect(parseGroupConfigRequest("/groupconfig Mi Grupo pág 2")).toEqual({
      kind: "menu",
      groupQuery: "Mi Grupo",
      page: 2,
    });
    expect(parseGroupConfigRequest("/groupconfig 2 /Ping")).toEqual({
      kind: "detail",
      groupQuery: "2",
      command: "/ping",
    });
    expect(
      parseGroupConfigRequest("/groupconfig 2 /ping disable admin"),
    ).toEqual({
      kind: "set",
      groupQuery: "2",
      command: "/ping",
      action: "disable",
      requiresAdmin: true,
    });
    expect(parseGroupConfigRequest("/groupconfig /ping prender")).toBeNull();
  });
});

describe("/groupconfig", () => {
  test("sin argumentos dentro del grupo abre el menú", async () => {
    await new GroupConfigCommand(deps).execute("/groupconfig", GROUP);
    expect(menus[0]!.jid).toBe(GROUP);
    expect(menus[0]!.options.body).toContain("✅ /ping · público");
    expect(menus[0]!.options.body).not.toContain("/approve");
    expect(menus[0]!.options.body).not.toContain("/enable");
  });

  test("por privado sin grupo ofrece elegir uno", async () => {
    await new GroupConfigCommand(deps).execute("/groupconfig", DM);
    expect(menus[0]!.options.body).toContain("¿Qué grupo querés configurar?");
    expect(ids()).toEqual([`cmd:/groupconfig ${GROUP}`]);
  });

  test("un comando abre su detalle", async () => {
    await new GroupConfigCommand(deps).execute(
      `/groupconfig ${GROUP} /top`,
      DM,
    );
    expect(menus[0]!.options.body).toContain("Acceso: 👑 solo admins");
    expect(ids()).toContain(`cmd:/groupconfig ${GROUP} /top enable public`);
  });

  test("cambiar guarda, conserva el acceso previo y muestra el detalle nuevo", async () => {
    group.commandOverrides = {
      "/top": { enabled: true, requiresAdmin: false },
    };
    await new GroupConfigCommand(deps).execute(
      `/groupconfig ${GROUP} /top disable`,
      DM,
    );
    expect(deps.groupService.setCommandOverride).toHaveBeenCalledWith(
      GROUP,
      "/top",
      { enabled: false, requiresAdmin: false },
    );
    const body = menus[0]!.options.body;
    expect(body).toContain("🚫 Listo: /top apagado en *Grupo de prueba*.");
    expect(body).toContain("Estado: 🚫 apagado");
    expect(body).toContain("Acceso: 👥 público");
  });

  test("no deja cambiar el acceso de un bloqueado ni tocar owner o /enable", async () => {
    const command = new GroupConfigCommand(deps);
    await command.execute("/groupconfig /ban enable public", GROUP);
    await command.execute("/groupconfig /approve disable", GROUP);
    await command.execute("/groupconfig /enable disable", GROUP);
    await command.execute("/groupconfig /nada", GROUP);
    expect(texts.map((t) => t.text)).toEqual([
      expect.stringContaining("está bloqueado"),
      expect.stringContaining("es solo del owner"),
      expect.stringContaining("siempre está disponible"),
      expect.stringContaining("No existe el comando /nada"),
    ]);
    expect(deps.groupService.setCommandOverride).not.toHaveBeenCalled();
  });
});
