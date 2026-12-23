import { afterEach, describe, expect, mock, test } from "bun:test";
import type { proto } from "baileys";
import {
  canonicalUserJid,
  clearIdentityMap,
  learnIdentity,
  type ParticipantIds,
} from "../../shared/utils/jid/identity-map";
import { IdentityResolver, type IdentityDeps } from "./identity";

const GROUP = "120363000000000001@g.us";
const LID = "222222222222222@lid";
const PN = "573000000002@s.whatsapp.net";

function setup(overrides: Partial<IdentityDeps> = {}) {
  const deps = {
    pnForLid: mock(async (_lid: string): Promise<string | null> => null),
    groupParticipants: mock(
      async (_group: string): Promise<ParticipantIds[]> => [],
    ),
    rekey: mock(async () => {}),
    ...overrides,
  };
  return { deps, resolver: new IdentityResolver(deps) };
}

function mentionMsg(jid: string, participant?: string): proto.IWebMessageInfo {
  return {
    key: { remoteJid: GROUP, id: "M1" },
    message: {
      extendedTextMessage: {
        text: "/balance @222222222222222",
        contextInfo: { mentionedJid: [jid], participant },
      },
    },
  };
}

afterEach(clearIdentityMap);

describe("IdentityResolver", () => {
  test("uses the Baileys mapping store and strips the device", async () => {
    const { resolver, deps } = setup({
      pnForLid: async () => "573000000002:0@s.whatsapp.net",
    });
    expect(await resolver.resolve(LID, GROUP)).toBe(PN);
    expect(deps.groupParticipants).not.toHaveBeenCalled();
  });

  test("falls back to group metadata, even if the store throws", async () => {
    const { resolver } = setup({
      pnForLid: async () => {
        throw new Error("not ready");
      },
      groupParticipants: async () => [{ id: LID, phoneNumber: PN }],
    });
    expect(await resolver.resolve(LID, GROUP)).toBe(PN);
  });

  test("an unresolvable LID stays as is and does not hammer metadata", async () => {
    const { resolver, deps } = setup();
    expect(await resolver.resolve(LID, GROUP)).toBe(LID);
    expect(await resolver.resolve(LID, GROUP)).toBe(LID);
    expect(deps.groupParticipants).toHaveBeenCalledTimes(1);
  });

  test("command mentions become phone JIDs and their data is moved", async () => {
    learnIdentity(LID, PN);
    const { resolver, deps } = setup();
    const original = mentionMsg(LID);
    const result = await resolver.withCanonicalMentions(original, GROUP);

    expect(
      result.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    ).toEqual([PN]);
    expect(deps.rekey).toHaveBeenCalledWith(GROUP, LID, PN);
    expect(result.key).toBe(original.key);
    // The received message is not modified.
    expect(
      original.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    ).toEqual([LID]);
  });

  test("learns the replied-to author without rewriting it", async () => {
    const { resolver } = setup({ pnForLid: async () => PN });
    const result = await resolver.withCanonicalMentions(
      mentionMsg(PN, LID),
      GROUP,
    );
    expect(
      result.message?.extendedTextMessage?.contextInfo?.participant,
    ).toBe(LID);
    expect(canonicalUserJid(LID)).toBe(PN);
  });

  test("someone re-joining a LID group keeps their phone identity", async () => {
    const { resolver, deps } = setup();
    expect(
      await resolver.resolveParticipants([{ id: LID, phoneNumber: PN }], GROUP),
    ).toEqual([PN]);
    expect(deps.rekey).toHaveBeenCalledWith(GROUP, LID, PN);
  });

  test("a failed data move does not break the message", async () => {
    learnIdentity(LID, PN);
    const { resolver } = setup({
      rekey: async () => {
        throw new Error("db down");
      },
    });
    expect(await resolver.resolveInGroup(LID, GROUP)).toBe(PN);
  });

  test("translates back to the ids WhatsApp uses in the group", async () => {
    const { resolver } = setup({
      groupParticipants: async () => [{ id: LID, phoneNumber: PN }],
    });
    expect(
      await resolver.toParticipantIds(GROUP, [PN, "573000000009@s.whatsapp.net"]),
    ).toEqual([LID, "573000000009@s.whatsapp.net"]);
  });
});
