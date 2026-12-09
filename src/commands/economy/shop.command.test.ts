import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { UserService } from "../../database/services/UserService/user.service";
import type { WalletService } from "../../database/services/WalletService/wallet.service";

const sendMessageToGroup = mock();
const debit = mock();
const setHandWeapon = mock();
const findOrCreatePlayer = mock();
const addPotion = mock();
const addDrug = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { ShopCommand } = await import("./shop.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakeWallet = { debit } as unknown as WalletService;
const fakeUsers = {
  setHandWeapon,
  findOrCreatePlayer,
  addPotion,
  addDrug,
} as unknown as UserService;

describe("ShopCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    debit.mockReset();
    setHandWeapon.mockReset();
    findOrCreatePlayer.mockReset();
    addPotion.mockReset();
    addDrug.mockReset();
    findOrCreatePlayer.mockResolvedValue({ ownedWeaponIds: [] });
  });

  test("/shop muestra menú con bebidas, drogas y espadas", async () => {
    const command = new ShopCommand();
    await command.execute("/shop", GROUP, SENDER);

    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(
        /Shop[\s\S]*\/shop drink[\s\S]*\/shop drug[\s\S]*\/shop sword/,
      ),
    );
  });

  test("/shop drink lista licores", async () => {
    const command = new ShopCommand();
    await command.execute("/shop drink", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Jugo Hit");
    expect(message).toContain("Smirnoff de tamarindo");
    expect(message).toContain("150,000");
  });

  test("/shop buy drink compra licor", async () => {
    debit.mockResolvedValue({ balance: 500 });
    addPotion.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeUsers);
    await command.execute("/shop buy drink 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 500);
    expect(addPotion).toHaveBeenCalledWith(GROUP, SENDER, "jugo-hit", 1);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("Jugo Hit"),
      [SENDER],
    );
  });

  test("/shop buy drink sin fondos", async () => {
    debit.mockResolvedValue(null);
    const command = new ShopCommand(fakeWallet, fakeUsers);
    await command.execute("/shop buy drink 5", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 150_000);
    expect(addPotion).not.toHaveBeenCalled();
  });

  test("/shop drug lista drogas", async () => {
    const command = new ShopCommand();
    await command.execute("/shop drug", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Perico");
    expect(message).toContain("Tusi");
    expect(message).toContain("Popper");
    expect(message).toContain("500,000");
  });

  test("/shop buy drug compra droga", async () => {
    debit.mockResolvedValue({ balance: 1000 });
    addDrug.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeUsers);
    await command.execute("/shop buy drug 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 200_000);
    expect(addDrug).toHaveBeenCalledWith(GROUP, SENDER, "perico", 1);
  });

  test("/shop sword 1 lista nivel 1 con precio nuevo", async () => {
    const command = new ShopCommand();
    await command.execute("/shop sword 1", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Nivel 1");
    expect(message).toContain("La chancla de mamá");
    expect(message).toContain("2,500");
  });

  test("/shop buy sword compra y pone en la mano", async () => {
    debit.mockResolvedValue({ balance: 5000 });
    setHandWeapon.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeUsers);
    await command.execute("/shop buy sword 1 1", GROUP, SENDER);

    expect(setHandWeapon).toHaveBeenCalledWith(GROUP, SENDER, {
      id: "la-chancla-de-mama-cultura-pop-memes",
      name: "La chancla de mamá (Cultura pop / Memes)",
    });
  });

  test("/shop buy sword rechaza saltarse el orden", async () => {
    findOrCreatePlayer.mockResolvedValue({ ownedWeaponIds: [] });
    const command = new ShopCommand(fakeWallet, fakeUsers);
    await command.execute("/shop buy sword 1 2", GROUP, SENDER);

    expect(debit).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/no puede saltarse[\s\S]*chancla/),
      [SENDER],
    );
  });
});
