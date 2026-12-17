import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { UserService } from "../../database/services/UserService/user.service";

const sendMessageToGroup = mock();
const findOrCreatePlayer = mock();
const upgradeRodEnchant = mock();
const removeEnchantBook = mock();
const addEnchantBook = mock();
const spendFishingXp = mock();
const addFishingXp = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { AnvilCommand } = await import("./anvil.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakeUsers = {
  findOrCreatePlayer,
  upgradeRodEnchant,
  removeEnchantBook,
  addEnchantBook,
  spendFishingXp,
  addFishingXp,
} as unknown as UserService;

describe("AnvilCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
    upgradeRodEnchant.mockReset();
    removeEnchantBook.mockReset();
    addEnchantBook.mockReset();
    spendFishingXp.mockReset();
    addFishingXp.mockReset();
  });

  test("exige yunque comprado", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hasAnvil: false,
      fishingXp: 100,
      inventory: {
        fishingRod: { id: "rod-wood", name: "Caña" },
        enchantBooks: [],
      },
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    });
    const command = new AnvilCommand(fakeUsers);
    await command.execute("/anvil", GROUP, SENDER);

    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("yunque");
  });

  test("/anvil luck exige el libro", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hasAnvil: true,
      fishingXp: 100,
      inventory: {
        fishingRod: { id: "rod-wood", name: "Caña" },
        enchantBooks: [],
      },
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    });
    const command = new AnvilCommand(fakeUsers);
    await command.execute("/anvil luck", GROUP, SENDER);

    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("no tiene");
    expect(spendFishingXp).not.toHaveBeenCalled();
  });

  test("/anvil luck exige XP suficiente", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hasAnvil: true,
      fishingXp: 5,
      inventory: {
        fishingRod: { id: "rod-wood", name: "Caña" },
        enchantBooks: [{ id: "book-luck-1", qty: 1 }],
      },
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    });
    const command = new AnvilCommand(fakeUsers);
    await command.execute("/anvil luck", GROUP, SENDER);

    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("XP");
    expect(spendFishingXp).not.toHaveBeenCalled();
    expect(removeEnchantBook).not.toHaveBeenCalled();
  });

  test("/anvil luck consume libro y XP", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hasAnvil: true,
      fishingXp: 50,
      inventory: {
        fishingRod: { id: "rod-wood", name: "Caña" },
        enchantBooks: [{ id: "book-luck-1", qty: 1 }],
      },
      rodEnchantments: { luckOfTheSea: 0, lure: 0 },
    });
    spendFishingXp.mockResolvedValue({ fishingXp: 30 });
    removeEnchantBook.mockResolvedValue({});
    upgradeRodEnchant.mockResolvedValue({
      rodEnchantments: { luckOfTheSea: 1, lure: 0 },
    });
    const command = new AnvilCommand(fakeUsers);
    await command.execute("/anvil luck", GROUP, SENDER);

    expect(spendFishingXp).toHaveBeenCalledWith(GROUP, SENDER, 20);
    expect(removeEnchantBook).toHaveBeenCalledWith(
      GROUP,
      SENDER,
      "book-luck-1",
      1,
    );
    expect(upgradeRodEnchant).toHaveBeenCalledWith(GROUP, SENDER, "luck");
    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("−20 XP");
  });
});
