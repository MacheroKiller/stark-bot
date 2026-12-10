import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { UserService } from "../../database/services/UserService/user.service";

const sendMessageToGroup = mock();
const findOrCreatePlayer = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { HpCommand, formatHpHearts } = await import("./hp.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";
const OTHER = "573009999999@s.whatsapp.net";

const fakeUserService = {
  findOrCreatePlayer,
} as unknown as UserService;

function msgWithMention(jid: string) {
  return {
    message: {
      extendedTextMessage: {
        contextInfo: {
          mentionedJid: [jid],
        },
      },
    },
  } as any;
}

describe("formatHpHearts", () => {
  test("100 HP = 10 corazones llenos", () => {
    expect(formatHpHearts(100)).toContain("❤️".repeat(10));
    expect(formatHpHearts(100)).toContain("HP: *100*");
  });

  test("75 HP = 7 llenos (floor) y 3 vacíos", () => {
    expect(formatHpHearts(75)).toContain("❤️".repeat(7) + "🖤".repeat(3));
    expect(formatHpHearts(75)).toContain("HP: *75*");
  });

  test("0 HP = 10 vacíos", () => {
    expect(formatHpHearts(0)).toContain("🖤".repeat(10));
    expect(formatHpHearts(0)).toContain("HP: *0*");
  });

  test("muestra decimales", () => {
    expect(formatHpHearts(93.5)).toContain("HP: *93.5*");
  });
});

describe("HpCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
  });

  test("muestra usage si no hay target válido", async () => {
    const command = new HpCommand(fakeUserService);
    await command.execute("/hp", GROUP, SENDER);

    expect(findOrCreatePlayer).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/\/hp me[\s\S]*\/help player/),
    );
  });

  test("/hp me muestra solo corazones", async () => {
    findOrCreatePlayer.mockResolvedValue({
      whatsappId: SENDER,
      groupWhatsappId: GROUP,
      hp: 100,
      inventory: { hand: [] },
    });

    const command = new HpCommand(fakeUserService);
    await command.execute("/hp me", GROUP, SENDER);

    expect(findOrCreatePlayer).toHaveBeenCalledWith(GROUP, SENDER);
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("❤️".repeat(10));
    expect(message).toContain("HP: *100*");
    expect(message).not.toContain("Mano");
  });

  test("/hp @user consulta al mencionado sin mostrar mano", async () => {
    findOrCreatePlayer.mockResolvedValue({
      whatsappId: OTHER,
      groupWhatsappId: GROUP,
      hp: 75,
      inventory: {
        hand: [{ id: "sword", name: "Espada" }],
      },
    });

    const command = new HpCommand(fakeUserService);
    await command.execute("/hp @user", GROUP, SENDER, msgWithMention(OTHER));

    expect(findOrCreatePlayer).toHaveBeenCalledWith(GROUP, OTHER);
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("❤️".repeat(7) + "🖤".repeat(3));
    expect(message).toContain("HP: *75*");
    expect(message).not.toContain("Espada");
    expect(message).not.toContain("Mano");
  });

  test("crea automáticamente al jugador si no existía", async () => {
    findOrCreatePlayer.mockResolvedValue({
      whatsappId: SENDER,
      groupWhatsappId: GROUP,
      hp: 100,
      inventory: { hand: [] },
      totalMessagesSent: 0,
      isAdmin: false,
    });

    const command = new HpCommand(fakeUserService);
    await command.execute("/hp me", GROUP, SENDER);

    expect(findOrCreatePlayer).toHaveBeenCalledTimes(1);
    expect(sendMessageToGroup).toHaveBeenCalledTimes(1);
  });

  test("rechaza uso fuera de grupo", async () => {
    const command = new HpCommand(fakeUserService);
    await command.execute("/hp me", "573001234567@s.whatsapp.net", SENDER);

    expect(findOrCreatePlayer).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      "573001234567@s.whatsapp.net",
      expect.stringContaining("solo funciona en un grupo"),
    );
  });
});
