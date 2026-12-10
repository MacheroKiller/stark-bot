import { beforeEach, describe, expect, mock, test } from "bun:test";

const sendMessageToGroup = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { PlayerCommand } = await import("./player.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

describe("PlayerCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
  });

  test("/player help muestra el menú de jugador", async () => {
    const command = new PlayerCommand();
    await command.execute("/player help", GROUP, SENDER);

    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/Jugador[\s\S]*\/hp me[\s\S]*\/help player/),
    );
  });

  test("sin subcomando válido muestra usage", async () => {
    const command = new PlayerCommand();
    await command.execute("/player", GROUP, SENDER);

    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("/player help"),
    );
  });

  test("rechaza uso fuera de grupo", async () => {
    const command = new PlayerCommand();
    await command.execute("/player help", SENDER, SENDER);

    expect(sendMessageToGroup).toHaveBeenCalledWith(
      SENDER,
      expect.stringContaining("solo funciona en un grupo"),
    );
  });
});
