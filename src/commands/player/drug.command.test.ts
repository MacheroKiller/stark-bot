import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { InventoryService } from "../../database/services/InventoryService/inventory.service";
import { drugBuffs } from "../../core/player/drug-buffs";

const sendMessageToGroup = mock();
const consumeDrug = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { DrugCommand } = await import("./drug.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakeInventory = { consumeDrug } as unknown as InventoryService;

describe("DrugCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    consumeDrug.mockReset();
    drugBuffs.clear();
  });

  test("usage si falta índice", async () => {
    const command = new DrugCommand(fakeInventory);
    await command.execute("/drug", GROUP, SENDER);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("/drug <1-4>"),
    );
  });

  test("sin droga en bolsa", async () => {
    consumeDrug.mockResolvedValue(null);
    const command = new DrugCommand(fakeInventory);
    await command.execute("/drug 1", GROUP, SENDER);

    expect(consumeDrug).toHaveBeenCalledWith(GROUP, SENDER, "perico");
    expect(drugBuffs.has(GROUP, SENDER, "gain_x2")).toBe(false);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("no tiene"),
      [SENDER],
    );
  });

  test("activa buff de perico", async () => {
    consumeDrug.mockResolvedValue({});
    const command = new DrugCommand(fakeInventory);
    await command.execute("/drug 1", GROUP, SENDER);

    expect(drugBuffs.has(GROUP, SENDER, "gain_x2")).toBe(true);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/Perico[\s\S]*2 min/),
      [SENDER],
    );
  });

  test("happy brownies dura 1 min", async () => {
    consumeDrug.mockResolvedValue({});
    const command = new DrugCommand(fakeInventory);
    await command.execute("/drug 4", GROUP, SENDER);

    expect(consumeDrug).toHaveBeenCalledWith(GROUP, SENDER, "happy-brownies");
    expect(drugBuffs.has(GROUP, SENDER, "keep_stake")).toBe(true);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/Happy Brownies[\s\S]*1 min/),
      [SENDER],
    );
  });

  test("activa buff de tusi", async () => {
    consumeDrug.mockResolvedValue({});
    const command = new DrugCommand(fakeInventory);
    await command.execute("/drug 2", GROUP, SENDER);

    expect(drugBuffs.has(GROUP, SENDER, "untouchable")).toBe(true);
  });
});
