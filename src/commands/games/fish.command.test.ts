import { beforeEach, describe, expect, mock, test } from "bun:test";
import { fishingCooldown } from "../../core/games/fishing";
import type { FishingService } from "../../database/services/FishingService/fishing.service";

const sendMessageToGroup = mock();
const getProfile = mock();
const addFishLoot = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { FishCommand } = await import("./fish.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakeFishing = { getProfile, addFishLoot } as unknown as FishingService;

describe("FishCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    getProfile.mockReset();
    addFishLoot.mockReset();
    fishingCooldown.clear();
  });

  test("pide caña si no hay", async () => {
    getProfile.mockResolvedValue({
      rodId: null,
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    });
    const command = new FishCommand(fakeFishing);
    await command.execute("/fish", GROUP, SENDER);

    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("no tiene caña");
    expect(addFishLoot).not.toHaveBeenCalled();
  });

  test("bloquea por cooldown", async () => {
    getProfile.mockResolvedValue({
      rodId: "rod-wood",
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    });
    fishingCooldown.tryAcquire(GROUP, SENDER);
    const command = new FishCommand(fakeFishing);
    await command.execute("/fish", GROUP, SENDER);

    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("espera");
    expect(addFishLoot).not.toHaveBeenCalled();
  });
});
