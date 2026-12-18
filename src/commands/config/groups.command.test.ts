import { describe, expect, mock, test } from "bun:test";
import type { Group } from "../../database/interfaces/group.interface";
import { GroupsCommand, type GroupsCommandDeps } from "./groups.command";

const DM = "100000000001@s.whatsapp.net";
const groups: Group[] = [
  { whatsappId: "111@g.us", name: "Familia", status: "approved" },
  { whatsappId: "222@g.us", name: "Trabajo", status: "pending", casinoEnabled: true },
];

function setup(participating: Map<string, number> | undefined = new Map([["222@g.us", 7]])) {
  const sent: { jid: string; text: string }[] = [];
  const deps: GroupsCommandDeps = {
    groupService: { findAll: async () => groups },
    isSummaryEnabled: () => false,
    fetchParticipating: async () => participating,
    send: mock(async (jid: string, text: string) => {
      sent.push({ jid, text });
    }),
  };
  return { command: new GroupsCommand(deps), sent };
}

describe("/groups", () => {
  test("solo por privado", async () => {
    const { command, sent } = setup();
    await command.execute("/groups", "111@g.us", DM);
    expect(sent[0]!.text).toContain("solo funciona por privado");
  });

  test("lista numerada", async () => {
    const { command, sent } = setup();
    await command.execute("/groups", DM, DM);
    expect(sent[0]!.jid).toBe(DM);
    expect(sent[0]!.text).toContain("1. *Familia*");
    expect(sent[0]!.text).toContain("🚪 el bot ya no está");
    expect(sent[0]!.text).toContain("2. *Trabajo* · ⏳ pendiente");
  });

  test("detalle por número o nombre", async () => {
    const { command, sent } = setup();
    await command.execute("/groups trabajo", DM, DM);
    expect(sent[0]!.text).toContain("👥 *2. Trabajo*");
    expect(sent[0]!.text).toContain("Participantes: 7");
    expect(sent[0]!.text).toContain("Casino: activo");
  });

  test("sin datos de WhatsApp igual responde", async () => {
    const { command, sent } = setup(undefined);
    await command.execute("/groups 1", DM, DM);
    expect(sent[0]!.text).toContain("👥 *1. Familia*");
    expect(sent[0]!.text).not.toContain("Participantes");
  });

  test("grupo inexistente", async () => {
    const { command, sent } = setup();
    await command.execute("/groups 9", DM, DM);
    expect(sent[0]!.text).toContain("No encontré");
  });

  test("bloqueado y solo owner", () => {
    const { command } = setup();
    expect(command.locked).toBe(true);
    expect(command.requiresOwner).toBe(true);
  });
});
