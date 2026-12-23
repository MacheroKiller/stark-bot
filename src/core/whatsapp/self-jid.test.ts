import { describe, expect, test } from "bun:test";
import { includesSelf } from "./self-jid";

const me = { id: "100000000009:12@s.whatsapp.net", lid: "900000000009:12@lid" };

describe("includesSelf", () => {
  test("por número, ignorando el dispositivo", () => {
    expect(includesSelf([{ id: "100000000009@s.whatsapp.net" }], me)).toBe(
      true,
    );
  });

  test("por LID o por el número que acompaña a un LID", () => {
    expect(includesSelf([{ id: "900000000009@lid" }], me)).toBe(true);
    expect(
      includesSelf(
        [{ id: "555@lid", phoneNumber: "100000000009@s.whatsapp.net" }],
        me,
      ),
    ).toBe(true);
    expect(includesSelf(["900000000009@lid"], me)).toBe(true);
  });

  test("otros participantes no", () => {
    expect(
      includesSelf([{ id: "100000000001@s.whatsapp.net" }, "222@lid"], me),
    ).toBe(false);
    expect(includesSelf([{ id: "100000000009@s.whatsapp.net" }], null)).toBe(
      false,
    );
  });
});
