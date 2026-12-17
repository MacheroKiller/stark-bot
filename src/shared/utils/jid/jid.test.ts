import { describe, expect, test } from "bun:test";
import {
  extractSenderJid,
  isGroupJid,
  isLidJid,
  jidUser,
  normalizeUserJid,
  phoneFromJid,
} from "./jid";

describe("extractSenderJid", () => {
  test("usa participant cuando existe", () => {
    const msg = {
      key: {
        participant: "573001234567@s.whatsapp.net",
        remoteJid: "123-456@g.us",
      },
    };
    expect(extractSenderJid(msg as any)).toBe("573001234567@s.whatsapp.net");
  });

  test("cae a remoteJid si no hay participant", () => {
    const msg = { key: { remoteJid: "573001234567@s.whatsapp.net" } };
    expect(extractSenderJid(msg as any)).toBe("573001234567@s.whatsapp.net");
  });

  test("devuelve undefined si no hay ninguno", () => {
    const msg = { key: {} };
    expect(extractSenderJid(msg as any)).toBeUndefined();
  });
});

describe("isGroupJid", () => {
  test("reconoce un JID de grupo", () => {
    expect(isGroupJid("123456-789@g.us")).toBe(true);
  });

  test("rechaza un JID de usuario", () => {
    expect(isGroupJid("573001234567@s.whatsapp.net")).toBe(false);
  });
});

describe("normalizeUserJid / jidUser / phoneFromJid", () => {
  test("strips device suffix and lower-cases", () => {
    expect(normalizeUserJid("573001234567:12@S.WHATSAPP.NET")).toBe("573001234567@s.whatsapp.net");
    expect(normalizeUserJid("111111111111111:3@lid")).toBe("111111111111111@lid");
    expect(normalizeUserJid("573001234567@c.us")).toBe("573001234567@s.whatsapp.net");
  });

  test("user part", () => {
    expect(jidUser("573001234567:2@s.whatsapp.net")).toBe("573001234567");
    expect(jidUser("111111111111111@lid")).toBe("111111111111111");
  });

  test("phone only for phone JIDs", () => {
    expect(phoneFromJid("573001234567@s.whatsapp.net")).toBe("+573001234567");
    expect(phoneFromJid("111111111111111@lid")).toBeUndefined();
    expect(phoneFromJid("123-456@g.us")).toBeUndefined();
    expect(isLidJid("1@lid")).toBe(true);
  });
});
