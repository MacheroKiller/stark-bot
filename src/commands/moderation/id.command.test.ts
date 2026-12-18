import { describe, expect, mock, test } from "bun:test";
import type { User } from "../../database/interfaces/user.interface";
import { IdCommand, type IdCommandDeps } from "./id.command";

const GROUP = "120363000000000001@g.us";
const ADMIN = "100000000002@s.whatsapp.net";
const TARGET = "100000000003@s.whatsapp.net";

function setup(sendFails = false) {
  const sent: { jid: string; text: string }[] = [];
  const deps: IdCommandDeps = {
    groupService: {
      findByWhatsappId: async () => ({ whatsappId: GROUP, name: "Grupo de prueba", status: "approved" }),
      isMuted: () => false,
      isMimicked: () => true,
    } as unknown as IdCommandDeps["groupService"],
    userService: {
      findUser: async () => ({ isAdmin: false, totalMessagesSent: 10, hp: 100 }) as User,
      findUserPositionList: async () => new Map([[TARGET, 5]]),
    } as unknown as IdCommandDeps["userService"],
    walletService: {
      findWallet: async () => ({ balance: 2500 }),
    } as unknown as IdCommandDeps["walletService"],
    isOwner: () => false,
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
    expect(sent[0]!.text).toContain("Imitado (/mimic): sí");
    expect(sent[1]).toEqual({ jid: GROUP, text: "📩 Te mandé la info por privado." });
  });

  test("si el privado falla, avisa en el grupo sin mostrar los datos", async () => {
    const { command, sent } = setup(true);
    await command.execute("/id @x", GROUP, ADMIN, mention);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.jid).toBe(GROUP);
    expect(sent[0]!.text).not.toContain(TARGET);
  });

  test("bloqueado y para admins", () => {
    const { command } = setup();
    expect(command.locked).toBe(true);
    expect(command.requiresAdmin).toBe(true);
  });
});
