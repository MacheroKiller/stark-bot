import { describe, expect, test } from "bun:test";
import type { Group } from "../../database/interfaces/group.interface";
import {
  findGroup,
  formatGroupDetail,
  formatGroupList,
  formatPendingGroups,
  groupDetailButtons,
  groupListButtons,
  pendingGroupButtons,
  groupLookupErrorText,
  normalizeGroupName,
  parseGroupConfigArgs,
  parseGroupPage,
} from "./group-lookup";

const groups: Group[] = [
  { whatsappId: "111@g.us", name: "Familia Pérez", status: "approved" },
  { whatsappId: "222@g.us", name: "Fútbol Martes", status: "pending" },
  {
    whatsappId: "333@g.us",
    name: "Fútbol Jueves",
    status: "rejected",
    botEnabled: false,
  },
  { whatsappId: "444@g.us", name: "Trabajo", status: "pending" },
];

describe("findGroup", () => {
  test("por número (con o sin #)", () => {
    expect(findGroup("2", groups)).toMatchObject({
      ok: true,
      index: 2,
      group: { whatsappId: "222@g.us" },
    });
    expect(findGroup("#4", groups)).toMatchObject({ ok: true, index: 4 });
    expect(findGroup("9", groups)).toEqual({ ok: false, reason: "not_found" });
    expect(findGroup("0", groups)).toEqual({ ok: false, reason: "not_found" });
  });

  test("por JID", () => {
    expect(findGroup("333@g.us", groups)).toMatchObject({ ok: true, index: 3 });
    expect(findGroup("999@g.us", groups)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  test("por nombre, sin tildes ni mayúsculas", () => {
    expect(findGroup("familia perez", groups)).toMatchObject({
      ok: true,
      index: 1,
    });
    expect(findGroup("TRABAJO", groups)).toMatchObject({ ok: true, index: 4 });
  });

  test("un fragmento único alcanza", () => {
    expect(findGroup("martes", groups)).toMatchObject({ ok: true, index: 2 });
  });

  test("fragmento ambiguo devuelve las opciones", () => {
    const lookup = findGroup("futbol", groups);
    expect(lookup).toMatchObject({ ok: false, reason: "ambiguous" });
    if (!lookup.ok && lookup.reason === "ambiguous") {
      expect(lookup.matches.map((m) => m.index)).toEqual([2, 3]);
      expect(groupLookupErrorText(lookup, "futbol")).toContain(
        "2. Fútbol Martes",
      );
    }
  });

  test("el nombre exacto gana sobre fragmentos", () => {
    const list: Group[] = [
      { whatsappId: "a@g.us", name: "Casa Grande", status: "approved" },
      { whatsappId: "b@g.us", name: "Casa", status: "approved" },
    ];
    expect(findGroup("casa", list)).toMatchObject({ ok: true, index: 2 });
  });

  test("vacío", () => {
    expect(findGroup("  ", groups)).toEqual({ ok: false, reason: "empty" });
    expect(normalizeGroupName("  Ñandú   Club ")).toBe("nandu club");
  });
});

describe("parseGroupConfigArgs", () => {
  test("nombre con espacios antes del comando", () => {
    expect(
      parseGroupConfigArgs("/groupconfig Familia Pérez /casino disable"),
    ).toEqual({
      groupQuery: "Familia Pérez",
      command: "/casino",
      action: "disable",
      requiresAdmin: undefined,
    });
  });

  test("número y nivel de acceso", () => {
    expect(
      parseGroupConfigArgs("/groupconfig 2 /sticker enable public"),
    ).toMatchObject({
      groupQuery: "2",
      requiresAdmin: false,
    });
    expect(
      parseGroupConfigArgs("/groupconfig 2 /top enable requiresAdmin"),
    ).toMatchObject({
      requiresAdmin: true,
    });
  });

  test("sin grupo (el actual)", () => {
    expect(parseGroupConfigArgs("/groupconfig /casino enable")).toMatchObject({
      groupQuery: "",
      command: "/casino",
    });
  });

  test("rechaza entradas inválidas", () => {
    expect(parseGroupConfigArgs("/groupconfig 2 casino disable")).toBeNull();
    expect(parseGroupConfigArgs("/groupconfig 2 /casino apagar")).toBeNull();
    expect(
      parseGroupConfigArgs("/groupconfig 2 /casino enable raro"),
    ).toBeNull();
    expect(
      parseGroupConfigArgs("/groupconfig 2 /casino enable admin extra"),
    ).toBeNull();
  });
});

describe("formatters", () => {
  test("lista con estados, bot apagado y grupos que el bot dejó", () => {
    const text = formatGroupList(
      groups,
      new Set(["111@g.us", "222@g.us", "333@g.us"]),
    );
    expect(text).toContain("1. *Familia Pérez* · ✅ aprobado");
    expect(text).toContain(
      "3. *Fútbol Jueves* · 🚫 rechazado · 💤 bot apagado",
    );
    expect(text).toContain(
      "4. *Trabajo* · ⏳ pendiente · 🚪 el bot ya no está",
    );
    expect(formatGroupList([])).toBe("No hay grupos registrados.");
  });

  test("pendientes con su número de /groups", () => {
    const text = formatPendingGroups(groups, "/approve");
    expect(text).toContain("2. Fútbol Martes");
    expect(text).toContain("4. Trabajo");
    expect(text).not.toContain("Familia");
    expect(formatPendingGroups([groups[0]!], "/approve")).toBe(
      "No hay grupos pendientes.",
    );
  });

  test("detalle con configuración", () => {
    const text = formatGroupDetail(
      {
        ...groups[0]!,
        casinoEnabled: true,
        mutedJids: ["x@s.whatsapp.net"],
        commandOverrides: {
          "/casino": { enabled: false },
          "/sticker": { enabled: true, requiresAdmin: false },
        },
      },
      1,
      { participants: 12, inGroup: true, summaryEnabled: false },
    );
    expect(text).toContain("👥 *1. Familia Pérez*");
    expect(text).toContain("JID: 111@g.us");
    expect(text).toContain("Participantes: 12");
    expect(text).toContain("Bot: activo");
    expect(text).toContain("Casino: activo");
    expect(text).toContain("Silenciados (/mute): 1");
    expect(text).toContain("🚫 /casino");
    expect(text).toContain("✅ /sticker · público");
  });
});

describe("buttons", () => {
  test("pendientes: un botón por grupo con su número", () => {
    const ids = pendingGroupButtons(groups, "/approve", "✅").map((b) =>
      "id" in b ? b.id : "",
    );
    expect(ids).toEqual(["cmd:/approve 2", "cmd:/approve 4"]);
  });

  test("lista: 5 grupos por página más anterior/siguiente", () => {
    const many: Group[] = Array.from({ length: 12 }, (_, i) => ({
      whatsappId: `${i}@g.us`,
      name: `G${i}`,
      status: "approved",
    }));
    const ids = (page: number) =>
      groupListButtons(many, page).map((b) => ("id" in b ? b.id : ""));
    expect(ids(1)).toHaveLength(6);
    expect(ids(2)).toEqual([
      "cmd:/groups 6",
      "cmd:/groups 7",
      "cmd:/groups 8",
      "cmd:/groups 9",
      "cmd:/groups 10",
      "cmd:/groups",
      "cmd:/groups pag 3",
    ]);
  });

  test("página: pag, página, p y fuera de rango", () => {
    expect(parseGroupPage("pag 2")).toBe(2);
    expect(parseGroupPage("Página 3")).toBe(3);
    expect(parseGroupPage("p2")).toBe(2);
    expect(parseGroupPage("2")).toBeUndefined();
    expect(parseGroupPage("pag 0")).toBeUndefined();
    expect(parseGroupPage("papas")).toBeUndefined();
  });

  test("el botón Lista del detalle vuelve a la página del grupo", () => {
    const ids = groupDetailButtons(groups[0]!, 7).map((b) =>
      "id" in b ? b.id : "",
    );
    expect(ids.at(-1)).toBe("cmd:/groups pag 2");
  });

  test("detalle: rechazado se puede aprobar; con bot apagado no hay botón de casino", () => {
    const ids = (g: Group, n: number) =>
      groupDetailButtons(g, n).map((b) => ("id" in b ? b.id : ""));
    expect(ids(groups[2]!, 3)).toEqual(["cmd:/approve 3", "cmd:/groups"]);
    expect(ids({ ...groups[0]!, botEnabled: false }, 1)).toEqual([
      "gcmd:111@g.us /enable bot",
      "cmd:/groupconfig 111@g.us",
      "cmd:/groups",
    ]);
  });
});
