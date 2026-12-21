import { beforeEach, describe, expect, test } from "bun:test";
import {
  clearMessageCache,
  lookupMessage,
  lookupName,
  lookupUsername,
  rememberMessage,
} from "./message-cache";

const GROUP = "120363000000000001@g.us";
const PN = "573000000001@s.whatsapp.net";
const LID = "111111111111111@lid";

describe("message cache", () => {
  beforeEach(() => clearMessageCache());

  test("remembers pushName for the sender JID and its alternate (LID/PN)", () => {
    rememberMessage({
      key: {
        remoteJid: GROUP,
        id: "M1",
        participant: LID,
        participantAlt: PN,
      } as never,
      pushName: "Carlos",
      messageTimestamp: 1_767_000_000,
      message: { conversation: "hola" },
    });
    expect(lookupName(LID)).toBe("Carlos");
    expect(lookupName(PN)).toBe("Carlos");
    // Device suffixes do not matter.
    expect(lookupName("573000000001:7@s.whatsapp.net")).toBe("Carlos");
  });

  test("remembers the original timestamp per chat + id", () => {
    rememberMessage({
      key: { remoteJid: GROUP, id: "M1", participant: PN },
      messageTimestamp: 1_767_000_000,
      message: { conversation: "hola" },
    });
    expect(lookupMessage(GROUP, "M1")?.timestamp).toBe(1_767_000_000_000);
    expect(lookupMessage("other@g.us", "M1")).toBeUndefined();
  });

  test("keeps only a short preview of what a message replied to", () => {
    rememberMessage({
      key: { remoteJid: GROUP, id: "M2", participant: PN },
      message: {
        extendedTextMessage: {
          text: "respuesta",
          contextInfo: {
            stanzaId: "M1",
            participant: LID,
            quotedMessage: { conversation: "x".repeat(1000) },
          },
        },
      },
    });
    const meta = lookupMessage(GROUP, "M2");
    expect(meta?.replyTo?.participant).toBe(LID);
    expect(meta?.replyTo?.preview.length).toBe(200);
  });

  test("own messages are recorded without a name", () => {
    rememberMessage({
      key: { remoteJid: GROUP, id: "B1", fromMe: true },
      pushName: "Bot",
      messageTimestamp: 10,
      message: { conversation: "pong" },
    });
    expect(lookupMessage(GROUP, "B1")?.timestamp).toBe(10_000);
  });

  test("remembers @username from groups (participant) and DMs (chat partner)", () => {
    rememberMessage({
      key: {
        remoteJid: GROUP,
        id: "U1",
        participant: LID,
        participantAlt: PN,
        participantUsername: "@carlitos",
      } as never,
      message: { conversation: "hola" },
    });
    expect(lookupUsername(LID)).toBe("carlitos");
    expect(lookupUsername(PN)).toBe("carlitos");

    rememberMessage({
      key: {
        remoteJid: "444444444444444@lid",
        id: "U2",
        remoteJidUsername: "dm_user",
      } as never,
      message: { conversation: "hola" },
    });
    expect(lookupUsername("444444444444444@lid")).toBe("dm_user");
  });

  test("own messages never store the recipient's username as ours", () => {
    rememberMessage({
      key: {
        remoteJid: "555555555555555@lid",
        id: "U3",
        fromMe: true,
        remoteJidUsername: "otro",
      } as never,
      message: { conversation: "hola" },
    });
    expect(lookupUsername("555555555555555@lid")).toBeUndefined();
  });

  test("never throws on malformed input", () => {
    expect(() => rememberMessage({} as never)).not.toThrow();
    expect(() =>
      rememberMessage({ key: { remoteJid: GROUP } } as never),
    ).not.toThrow();
  });
});
