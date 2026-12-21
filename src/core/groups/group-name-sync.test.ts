import { describe, expect, test } from "bun:test";
import { syncGroupNames } from "./group-name-sync";

const groups = [
  { whatsappId: "111@g.us", name: "Viejo nombre" },
  { whatsappId: "222@g.us", name: "Igual" },
  { whatsappId: "333@g.us", name: "Ya no estoy" },
];

describe("syncGroupNames", () => {
  test("actualiza solo los que cambiaron y conserva el orden", async () => {
    const calls: [string, string][] = [];
    const result = await syncGroupNames(
      groups,
      new Map([
        ["111@g.us", "Nombre nuevo "],
        ["222@g.us", "Igual"],
      ]),
      async (jid, name) => {
        calls.push([jid, name]);
      },
    );

    expect(calls).toEqual([["111@g.us", "Nombre nuevo"]]);
    expect(result.groups.map((g) => g.name)).toEqual([
      "Nombre nuevo",
      "Igual",
      "Ya no estoy",
    ]);
    expect(result.renamed).toEqual([
      { whatsappId: "111@g.us", from: "Viejo nombre", to: "Nombre nuevo" },
    ]);
  });

  test("ignora asuntos vacíos", async () => {
    const result = await syncGroupNames(
      groups,
      new Map([["111@g.us", "  "]]),
      async () => {
        throw new Error("no debería llamarse");
      },
    );
    expect(result.renamed).toHaveLength(0);
  });
});
