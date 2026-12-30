import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Group } from "../../database/interfaces/group.interface";
import {
  DisableBotCommand,
  EnableBotCommand,
  isBotEnableCommand,
  type BotToggleDeps,
} from "./botToggle.command";

const GROUP = "120363000000000001@g.us";
const ADMIN = "100000000002@s.whatsapp.net";
const OWNER = "100000000001@s.whatsapp.net";
const ADMIN_LID = "200000000000002@lid";

let group: Group;
let sent: { jid: string; text: string }[];
let deps: BotToggleDeps;

beforeEach(() => {
  group = { whatsappId: GROUP, name: "Grupo de prueba", status: "approved" };
  sent = [];
  deps = {
    groupService: {
      findByWhatsappId: mock(async () => group),
      setBotEnabled: mock(async (_jid: string, enabled: boolean) => {
        group.botEnabled = enabled;
        return null;
      }),
      findAll: mock(async () => [
        { whatsappId: "120363000000000009@g.us" },
        group,
      ]),
    } as unknown as BotToggleDeps["groupService"],
    send: mock(async (jid: string, text: string) => {
      sent.push({ jid, text });
    }),
    getOwnerJids: () => [OWNER],
    isOwner: (jid: string) => jid === OWNER,
    pnForLid: async (lid: string) => (lid === ADMIN_LID ? ADMIN : undefined),
    lookupName: (jid: string) => (jid === ADMIN ? "Admin Prueba" : undefined),
    stopGroupActivity: mock(async () => {}),
  };
});

describe("/disable bot", () => {
  test("apaga el bot, frena las mesas y avisa al grupo y al owner", async () => {
    await new DisableBotCommand(deps).execute("/disable bot", GROUP, ADMIN);

    expect(group.botEnabled).toBe(false);
    expect(deps.stopGroupActivity).toHaveBeenCalledWith(GROUP);
    expect(sent[0]).toMatchObject({ jid: GROUP });
    expect(sent[0]!.text).toContain("Bot apagado");
    expect(sent[1]).toMatchObject({ jid: OWNER });
    expect(sent[1]!.text).toContain("Grupo de prueba");
  });

  test("no le avisa al owner por privado si fue él", async () => {
    await new DisableBotCommand(deps).execute("/disable bot", GROUP, OWNER);
    expect(sent.map((m) => m.jid)).toEqual([GROUP]);
  });

  test("si ya estaba apagado no hace nada", async () => {
    group.botEnabled = false;
    await new DisableBotCommand(deps).execute("/disable bot", GROUP, ADMIN);
    expect(deps.groupService.setBotEnabled).not.toHaveBeenCalled();
    expect(sent[0]!.text).toContain("ya está apagado");
  });

  test("pide el argumento bot", async () => {
    await new DisableBotCommand(deps).execute("/disable", GROUP, ADMIN);
    expect(deps.groupService.setBotEnabled).not.toHaveBeenCalled();
    expect(sent[0]!.text).toContain("/disable bot");
  });

  test("bloqueado y para admins", () => {
    const command = new DisableBotCommand(deps);
    expect(command.locked).toBe(true);
    expect(command.requiresAdmin).toBe(true);
  });
});

describe("/enable bot", () => {
  test("lo vuelve a prender", async () => {
    group.botEnabled = false;
    await new EnableBotCommand(deps).execute("/enable BOT", GROUP, ADMIN);
    expect(group.botEnabled).toBe(true);
    expect(deps.stopGroupActivity).not.toHaveBeenCalled();
    expect(sent[0]!.text).toContain("Bot activo");
  });

  test("isBotEnableCommand", () => {
    expect(isBotEnableCommand("/enable bot")).toBe(true);
    expect(isBotEnableCommand("  /ENABLE bot")).toBe(true);
    expect(isBotEnableCommand("/enabled")).toBe(false);
    expect(isBotEnableCommand("/disable bot")).toBe(false);
  });
});

describe("aviso al owner", () => {
  test("dice quién fue con nombre y teléfono, qué implica y cómo revertirlo", async () => {
    await new DisableBotCommand(deps).execute("/disable bot", GROUP, ADMIN_LID);

    const notice = sent.find((m) => m.jid === OWNER)!.text;
    expect(notice).toContain("⏸️ *Bot apagado* en *Grupo de prueba*");
    expect(notice).toContain("Por: Admin Prueba · +100000000002 (admin)");
    expect(notice).not.toContain("200000000000002");
    expect(notice).toContain("No cuenta mensajes");
    expect(notice).toContain("`/enable bot`");
    expect(notice).toContain("`/groups 2`");
  });

  test("sin nombre ni teléfono no hace pasar el LID por un número", async () => {
    deps.pnForLid = async () => undefined;
    deps.lookupName = () => undefined;
    await new DisableBotCommand(deps).execute(
      "/disable bot",
      GROUP,
      "300000000000003@lid",
    );

    const notice = sent.find((m) => m.jid === OWNER)!.text;
    expect(notice).toContain("usuario con número oculto (LID 300000000000003)");
  });

  test("al prenderlo también avisa", async () => {
    group.botEnabled = false;
    await new EnableBotCommand(deps).execute("/enable bot", GROUP, ADMIN);

    const notice = sent.find((m) => m.jid === OWNER)!.text;
    expect(notice).toContain("✅ *Bot prendido* en *Grupo de prueba*");
    expect(notice).toContain("Por: Admin Prueba · +100000000002 (admin)");
  });
});
