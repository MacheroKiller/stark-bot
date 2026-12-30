import { describe, expect, test } from "bun:test";
import type { User } from "../../database/interfaces/user.interface";
import { formatUserInfo, resolveIdTarget } from "./user-info";

const SENDER = "100000000001@s.whatsapp.net";
const OTHER = "100000000002@s.whatsapp.net";

describe("resolveIdTarget", () => {
  test("mención, luego respuesta, luego quien lo manda", () => {
    expect(
      resolveIdTarget(
        {
          message: {
            extendedTextMessage: {
              contextInfo: { mentionedJid: [OTHER], participant: SENDER },
            },
          },
        },
        SENDER,
      ),
    ).toBe(OTHER);
    expect(
      resolveIdTarget(
        {
          message: {
            extendedTextMessage: { contextInfo: { participant: OTHER } },
          },
        },
        SENDER,
      ),
    ).toBe(OTHER);
    expect(resolveIdTarget(undefined, SENDER)).toBe(SENDER);
  });
});

describe("formatUserInfo", () => {
  const user = { isAdmin: true, totalMessagesSent: 42 } as User;

  test("usuario con registro", () => {
    const text = formatUserInfo({
      jid: OTHER,
      groupName: "Grupo de prueba",
      isOwner: false,
      user,
      position: 3,
      balance: 1500,
      hp: 80,
      muted: true,
      mimicked: false,
    });
    expect(text).toContain(`JID: ${OTHER}`);
    expect(text).toContain("Número: +100000000002");
    expect(text).toContain("Rol: admin");
    expect(text).toContain("Mensajes: 42 (puesto #3)");
    expect(text).toContain("HP: 80");
    expect(text).toContain("Silenciado (/mute): sí");
    expect(text).toContain("Saldo:");
  });

  test("LID sin registro", () => {
    const text = formatUserInfo({
      jid: "123456789@lid",
      groupName: "Grupo de prueba",
      isOwner: true,
      user: null,
      muted: false,
      mimicked: false,
    });
    expect(text).toContain("Número: oculto (LID)");
    expect(text).toContain("Rol: owner del bot");
    expect(text).toContain("Sin registro en este grupo");
    expect(text).not.toContain("Saldo");
  });
});
