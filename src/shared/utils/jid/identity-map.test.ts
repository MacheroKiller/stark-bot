import { afterEach, describe, expect, test } from "bun:test";
import {
  aliasOfJid,
  canonicalUserJid,
  clearIdentityMap,
  learnIdentity,
  participantJid,
} from "./identity-map";

const LID = "222222222222222@lid";
const PN = "573000000002@s.whatsapp.net";

afterEach(clearIdentityMap);

describe("identity map", () => {
  test("maps in both directions, whatever the argument order or device", () => {
    learnIdentity("573000000002:7@s.whatsapp.net", LID);
    expect(canonicalUserJid("222222222222222:7@lid")).toBe(PN);
    expect(canonicalUserJid(PN)).toBe(PN);
    expect(aliasOfJid(PN)).toBe(LID);
    expect(aliasOfJid(LID)).toBe(PN);
  });

  test("ignores pairs that are not LID + phone", () => {
    learnIdentity(LID, "333333333333333@lid");
    learnIdentity(PN, "573000000003@s.whatsapp.net");
    learnIdentity(LID, undefined);
    expect(canonicalUserJid(LID)).toBe(LID);
    expect(aliasOfJid(PN)).toBeUndefined();
  });

  test("participants resolve to the phone in LID and PN groups", () => {
    expect(participantJid({ id: LID, phoneNumber: PN })).toBe(PN);
    expect(participantJid({ id: PN, lid: LID })).toBe(PN);
    expect(participantJid({ id: "444444444444444@lid" })).toBe(
      "444444444444444@lid",
    );
  });
});
