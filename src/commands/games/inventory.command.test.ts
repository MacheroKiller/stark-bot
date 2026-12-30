import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { PlayerService } from "../../database/services/PlayerService/player.service";

const sendMessageToGroup = mock();
const findOrCreatePlayer = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { InventoryCommand } = await import("./inventory.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

describe("InventoryCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
  });

  test("lista número de catálogo, nombre y cantidad", async () => {
    findOrCreatePlayer.mockResolvedValue({
      inventory: {
        fish: [{ id: "raw-cod", qty: 4 }],
        enchantBooks: [],
      },
    });
    const players = { findOrCreatePlayer } as unknown as PlayerService;
    await new InventoryCommand(players).execute("/inventory", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("1. Bacalao crudo · x4 ·");
    expect(text).toContain("Valor:");
  });
});
