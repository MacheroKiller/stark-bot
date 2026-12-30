import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { SendButtonsOptions } from "../../core/whatsapp/send-buttons";
import type { GlobalToggleDeps } from "./globalCommand.toggle";
import { GlobalDisableCommand } from "./globalDisable.command";
import { GlobalEnableCommand } from "./globalEnable.command";

const DM = "100000000001@s.whatsapp.net";

let stored: { command: string; enabled: boolean }[];
let texts: string[];
let menus: SendButtonsOptions[];
let deps: GlobalToggleDeps;

beforeEach(() => {
  stored = [];
  texts = [];
  menus = [];
  deps = {
    configService: {
      findAll: async () => stored,
      enable: mock(async (command: string) => {
        stored = stored.filter((s) => s.command !== command);
        return null;
      }),
      disable: mock(async (command: string) => {
        stored.push({ command, enabled: false });
        return null;
      }),
    } as unknown as GlobalToggleDeps["configService"],
    commands: async () => [
      { command: "/ping" },
      { command: "/attack" },
      { command: "/casino", requiresAdmin: true },
    ],
    send: async (_jid: string, text: string) => {
      texts.push(text);
    },
    sendButtons: async (_jid: string, options: SendButtonsOptions) => {
      menus.push(options);
    },
  };
});

describe("/globaldisable y /globalenable", () => {
  test("sin comando abren el menú global", async () => {
    await new GlobalEnableCommand(deps).execute("/globalenable", DM, DM);
    expect(menus[0]!.body).toContain("🌐 *Comandos en todos los grupos*");
    expect(menus[0]!.body).not.toContain("/casino");
  });

  test("apagar guarda el motivo y vuelve a mostrar el menú actualizado", async () => {
    await new GlobalDisableCommand(deps).execute(
      "/globaldisable attack mantenimiento",
      DM,
      DM,
    );
    expect(deps.configService.disable).toHaveBeenCalledWith(
      "/attack",
      DM,
      "mantenimiento",
    );
    expect(menus[0]!.body).toContain("⛔ Listo: /attack apagado");
    expect(menus[0]!.body).toContain("⛔ /attack");
    const ids = menus[0]!.buttons.map((b) => ("id" in b ? b.id : ""));
    expect(ids).toContain("cmd:/globalenable /attack");
  });

  test("no apaga los exentos ni comandos que no existen", async () => {
    const command = new GlobalDisableCommand(deps);
    await command.execute("/globaldisable /casino", DM, DM);
    await command.execute("/globaldisable /nada", DM, DM);
    expect(texts[0]).toContain("no se puede apagar globalmente");
    expect(texts[1]).toContain("No existe el comando /nada");
    expect(deps.configService.disable).not.toHaveBeenCalled();
  });
});
