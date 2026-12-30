import { describe, expect, mock, test } from "bun:test";
import type { Group } from "../../database/interfaces/group.interface";
import type { SendButtonsOptions } from "../../core/whatsapp/send-buttons";
import {
  GroupsCommand,
  type GroupsCommandDeps,
  type ParticipatingGroups,
} from "./groups.command";

const DM = "100000000001@s.whatsapp.net";
const groups: Group[] = [
  { whatsappId: "111@g.us", name: "Familia", status: "approved" },
  {
    whatsappId: "222@g.us",
    name: "Trabajo",
    status: "pending",
    casinoEnabled: true,
  },
];

function setup(
  participating: ParticipatingGroups | undefined = new Map([
    ["222@g.us", { participants: 7, subject: "Trabajo" }],
  ]),
  buttonsWork = false,
  list: Group[] = groups,
) {
  const sent: { jid: string; text: string }[] = [];
  const renames: [string, string][] = [];
  const buttonMessages: { jid: string; body: string; ids: string[] }[] = [];
  const deps: GroupsCommandDeps = {
    groupService: {
      findAll: async () => list,
      setName: async (jid: string, name: string) => {
        renames.push([jid, name]);
        return true;
      },
    },
    isSummaryEnabled: () => false,
    fetchParticipating: async () => participating,
    send: mock(async (jid: string, text: string) => {
      sent.push({ jid, text });
    }),
    sendButtons: mock(async (jid: string, options: SendButtonsOptions) => {
      if (!buttonsWork) return false;
      buttonMessages.push({
        jid,
        body: options.body,
        ids: options.buttons.map((b) => ("id" in b ? String(b.id) : "")),
      });
      return true;
    }),
  };
  return { command: new GroupsCommand(deps), sent, buttonMessages, renames };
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

  test("lista con un botón por grupo", async () => {
    const { command, sent, buttonMessages } = setup(undefined, true);
    await command.execute("/groups", DM, DM);
    expect(sent).toHaveLength(0);
    expect(buttonMessages[0]!.ids).toEqual(["cmd:/groups 1", "cmd:/groups 2"]);
  });

  test("detalle de un pendiente: aprobar, rechazar y volver", async () => {
    const { command, buttonMessages } = setup(undefined, true);
    await command.execute("/groups 2", DM, DM);
    expect(buttonMessages[0]!.ids).toEqual([
      "cmd:/approve 2",
      "cmd:/reject 2",
      "cmd:/groups",
    ]);
  });

  test("detalle de un aprobado: switches que corren en el grupo", async () => {
    const { command, buttonMessages } = setup(undefined, true);
    await command.execute("/groups 1", DM, DM);
    expect(buttonMessages[0]!.ids).toEqual([
      "gcmd:111@g.us /disable bot",
      "gcmd:111@g.us /casino enable",
      "cmd:/groupconfig 111@g.us",
      "cmd:/groups",
    ]);
  });

  test("más de 5 grupos: paginado con anterior y siguiente", async () => {
    const many: Group[] = Array.from({ length: 12 }, (_, i) => ({
      whatsappId: `${i + 1}@g.us`,
      name: `G${i + 1}`,
      status: "approved",
    }));

    const first = setup(undefined, true, many);
    await first.command.execute("/groups", DM, DM);
    expect(first.buttonMessages[0]!.body).toContain("página 1/3");
    expect(first.buttonMessages[0]!.body).not.toContain("6. *G6*");
    expect(first.buttonMessages[0]!.ids).toEqual([
      "cmd:/groups 1",
      "cmd:/groups 2",
      "cmd:/groups 3",
      "cmd:/groups 4",
      "cmd:/groups 5",
      "cmd:/groups pag 2",
    ]);

    const middle = setup(undefined, true, many);
    await middle.command.execute("/groups pag 2", DM, DM);
    expect(middle.buttonMessages[0]!.body).toContain("6. *G6*");
    expect(middle.buttonMessages[0]!.ids.slice(-2)).toEqual([
      "cmd:/groups",
      "cmd:/groups pag 3",
    ]);

    const last = setup(undefined, true, many);
    await last.command.execute("/groups pag 9", DM, DM);
    expect(last.buttonMessages[0]!.body).toContain("página 3/3");
    expect(last.buttonMessages[0]!.ids).toEqual([
      "cmd:/groups 11",
      "cmd:/groups 12",
      "cmd:/groups pag 2",
    ]);
  });

  test("actualiza nombres que cambiaron en WhatsApp", async () => {
    const { command, sent, renames } = setup(
      new Map([["111@g.us", { participants: 3, subject: "Familia 2026" }]]),
    );
    await command.execute("/groups", DM, DM);
    expect(renames).toEqual([["111@g.us", "Familia 2026"]]);
    expect(sent[0]!.text).toContain("1. *Familia 2026*");
  });
});
