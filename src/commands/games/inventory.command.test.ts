import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { FishingService } from "../../database/services/FishingService/fishing.service";

const sendMessageToGroup = mock();
const getProfile = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { InventoryCommand } = await import("./inventory.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

describe("InventoryCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    getProfile.mockReset();
  });

  test("lista número de catálogo, nombre y cantidad", async () => {
    getProfile.mockResolvedValue({
      fish: [{ id: "raw-cod", qty: 4 }],
      enchantBooks: [],
    });
    const fishing = { getProfile } as unknown as FishingService;
    await new InventoryCommand(fishing).execute("/inventory", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("1. Bacalao crudo · x4 ·");
    expect(text).toContain("Valor:");
  });
});
