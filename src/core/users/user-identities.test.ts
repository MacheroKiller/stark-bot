import { describe, expect, test } from "bun:test";
import { resolveUserIdentities } from "./user-identities";

const LID = "200000000003@lid";
const PHONE = "100000000003@s.whatsapp.net";

describe("resolveUserIdentities", () => {
  test("LID con número conocido: número primero y ambos en all", async () => {
    const ids = await resolveUserIdentities(LID, async () => PHONE);
    expect(ids).toEqual({ jid: PHONE, lid: LID, all: [PHONE, LID] });
  });

  test("LID sin número conocido: queda el LID", async () => {
    const ids = await resolveUserIdentities(LID, async () => undefined);
    expect(ids).toEqual({ jid: LID, all: [LID] });
  });

  test("si la consulta falla, queda el LID", async () => {
    const ids = await resolveUserIdentities(LID, async () => {
      throw new Error("sin socket");
    });
    expect(ids.all).toEqual([LID]);
  });

  test("un número se devuelve normalizado y sin consultar", async () => {
    const ids = await resolveUserIdentities(
      "100000000003:4@s.whatsapp.net",
      async () => {
        throw new Error("no debería consultar");
      },
    );
    expect(ids).toEqual({ jid: PHONE, all: [PHONE] });
  });
});
