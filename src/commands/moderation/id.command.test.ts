import { describe, expect, mock, test } from "bun:test";
import type { User } from "../../database/interfaces/user.interface";
import { IdCommand, type IdCommandDeps } from "./id.command";

const GROUP = "120363000000000001@g.us";
const ADMIN = "100000000002@s.whatsapp.net";
const TARGET = "100000000003@s.whatsapp.net";

const TARGET_LID = "200000000003@lid";

function setup(sendFails = false, pn: Record<string, string> = {}) {
  const sent: { jid: string; text: string }[] = [];
  const deps: IdCommandDeps = {
    groupService: {
      findByWhatsappId: async () => ({
        whatsappId: GROUP,
        name: "Grupo de prueba",
        status: "approved",
      }),
      isMuted: () => false,
      isMimicked: () => true,
    } as unknown as IdCommandDeps["groupService"],
    userService: {
      findUser: async () => ({ isAdmin: false, totalMessagesSent: 10 }) as User,
      findUserPositionList: async () => new Map([[TARGET, 5]]),
    } as unknown as IdCommandDeps["userService"],
    walletService: {
      findWallet: async () => ({ balance: 2500 }),
    } as unknown as IdCommandDeps["walletService"],
    playerService: {
      findPlayer: async () => ({ hp: 64 }),
    } as unknown as IdCommandDeps["playerService"],
    isOwner: () => false,
    pnForLid: async (lid: string) => pn[lid],
    send: mock(async (jid: string, text: string) => {
      if (sendFails && jid === ADMIN) throw new Error("no dm");
      sent.push({ jid, text });
    }),
  };
  return { command: new IdCommand(deps), sent };
}

const mention = {
  message: { extendedTextMessage: { contextInfo: { mentionedJid: [TARGET] } } },
};

describe("/id", () => {
  test("manda los datos al privado y avisa en el grupo", async () => {
    const { command, sent } = setup();
    await command.execute("/id @x", GROUP, ADMIN, mention);

    expect(sent[0]!.jid).toBe(ADMIN);
    expect(sent[0]!.text).toContain(`JID: ${TARGET}`);
    expect(sent[0]!.text).toContain("Mensajes: 10 (puesto #5)");
    expect(sent[0]!.text).toContain("HP: 64");
    expect(sent[0]!.text).toContain("Imitado (/mimic): sí");
    expect(sent[1]).toEqual({
      jid: GROUP,
      text: "📩 Te mandé la info por privado.",
    });
  });

  test("si el privado falla, avisa en el grupo sin mostrar los datos", async () => {
    const { command, sent } = setup(true);
    await command.execute("/id @x", GROUP, ADMIN, mention);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.jid).toBe(GROUP);
    expect(sent[0]!.text).not.toContain(TARGET);
  });

  test("una mención por LID muestra el JID de número para copiar", async () => {
    const { command, sent } = setup(false, { [TARGET_LID]: TARGET });
    await command.execute("/id @x", GROUP, ADMIN, {
      message: {
        extendedTextMessage: { contextInfo: { mentionedJid: [TARGET_LID] } },
      },
    });

    expect(sent[0]!.text).toContain(`JID: ${TARGET}`);
    expect(sent[0]!.text).toContain("Número: +100000000003");
    expect(sent[0]!.text).toContain(`LID: ${TARGET_LID}`);
  });

  test("si WhatsApp no conoce el número, queda el LID", async () => {
    const { command, sent } = setup();
    await command.execute("/id @x", GROUP, ADMIN, {
      message: {
        extendedTextMessage: { contextInfo: { mentionedJid: [TARGET_LID] } },
      },
    });

    expect(sent[0]!.text).toContain(`JID: ${TARGET_LID}`);
    expect(sent[0]!.text).toContain("Número: oculto (LID)");
  });

  test("bloqueado y para admins", () => {
    const { command } = setup();
    expect(command.locked).toBe(true);
    expect(command.requiresAdmin).toBe(true);
  });
});
