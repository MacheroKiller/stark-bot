import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { CombatService } from "../../database/services/CombatService/combat.service";
import type { InventoryService } from "../../database/services/InventoryService/inventory.service";
import type { PlayerService } from "../../database/services/PlayerService/player.service";

const sendMessageToGroup = mock();
const findOrCreatePlayer = mock();
const consumePotion = mock();
const healHp = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { DrinkCommand } = await import("./drink.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakePlayers = { findOrCreatePlayer } as unknown as PlayerService;
const fakeInventory = { consumePotion } as unknown as InventoryService;
const fakeCombat = { healHp } as unknown as CombatService;

function newCommand() {
  return new DrinkCommand(fakePlayers, fakeInventory, fakeCombat);
}

describe("DrinkCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
    consumePotion.mockReset();
    healHp.mockReset();
  });

  test("usage si falta índice", async () => {
    const command = newCommand();
    await command.execute("/drink", GROUP, SENDER);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("/drink <1-5>"),
    );
  });

  test("no gasta bebida si HP está full", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hp: 100,
      inventory: { potions: [] },
    });
    const command = newCommand();
    await command.execute("/drink 1", GROUP, SENDER);

    expect(consumePotion).not.toHaveBeenCalled();
    expect(healHp).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("full HP"),
      [SENDER],
    );
  });

  test("sin poción en bolsa", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hp: 50,
      inventory: { potions: [] },
    });
    consumePotion.mockResolvedValue(null);
    const command = newCommand();
    await command.execute("/drink 1", GROUP, SENDER);

    expect(consumePotion).toHaveBeenCalledWith(GROUP, SENDER, "jugo-hit");
    expect(healHp).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("no tiene"),
      [SENDER],
    );
  });

  test("bebe y cura", async () => {
    findOrCreatePlayer.mockResolvedValue({
      hp: 50,
      inventory: { potions: [] },
    });
    consumePotion.mockResolvedValue({ hp: 50 });
    healHp.mockResolvedValue({ hp: 55 });

    const command = newCommand();
    await command.execute("/drink 1", GROUP, SENDER);

    expect(healHp).toHaveBeenCalledWith(GROUP, SENDER, 5);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/Jugo Hit[\s\S]*HP: \*55\*/),
      [SENDER],
    );
  });
});
