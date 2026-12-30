import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { ShopServices } from "./shop/shop-services";
import type { WalletService } from "../../database/services/WalletService/wallet.service";

const sendMessageToGroup = mock();
const debit = mock();
const credit = mock();
const equipWeapon = mock();
const findOrCreatePlayer = mock();
const addPotion = mock();
const addDrug = mock();
const addLuxury = mock();
const removeLuxury = mock();
const setFishingRod = mock();
const getProfile = mock();
const setHasAnvil = mock();
const removeFishLoot = mock();
const clearFishLoot = mock();
mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { ShopCommand } = await import("./shop.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakeWallet = { debit, credit } as unknown as WalletService;
const fakeServices = {
  players: { findOrCreatePlayer },
  combat: { equipWeapon },
  inventory: { addPotion, addDrug, addLuxury, removeLuxury },
  fishing: {
    getProfile,
    setFishingRod,
    setHasAnvil,
    removeFishLoot,
    clearFishLoot,
  },
} as unknown as ShopServices;

const LUXURY_FIXTURE = [
  {
    id: "r1",
    name: "R1",
    category: "moto",
    price: 1_000,
    description: "Una sola.",
  },
  {
    id: "ninja",
    name: "Ninja",
    category: "moto",
    price: 800,
    description: "Otra moto.",
  },
];

describe("ShopCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    debit.mockReset();
    credit.mockReset();
    equipWeapon.mockReset();
    findOrCreatePlayer.mockReset();
    addPotion.mockReset();
    addDrug.mockReset();
    addLuxury.mockReset();
    removeLuxury.mockReset();
    setFishingRod.mockReset();
    setHasAnvil.mockReset();
    removeFishLoot.mockReset();
    clearFishLoot.mockReset();
    findOrCreatePlayer.mockResolvedValue({
      ownedWeaponIds: [],
      ownedLuxuryIds: [],
      inventory: { potions: [], drugs: [] },
    });
    getProfile.mockReset().mockResolvedValue({
      rodId: null,
      hasAnvil: false,
      fish: [],
      enchantBooks: [],
    });
  });

  test("/shop muestra menú con bebidas, drogas, espadas, lujos y pesca", async () => {
    const command = new ShopCommand(fakeWallet, fakeServices, [], {
      findByWhatsappId: async () => null,
      isCasinoEnabled: () => true,
    });
    await command.execute("/shop", GROUP, SENDER);

    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(
        /Tienda[\s\S]*\/shop drink[\s\S]*\/shop drug[\s\S]*\/shop sword[\s\S]*\/shop luxury[\s\S]*\/shop fish/,
      ),
    );
  });

  test("/shop oculta las drogas con el casino apagado", async () => {
    const command = new ShopCommand(fakeWallet, fakeServices, [], {
      findByWhatsappId: async () => null,
      isCasinoEnabled: () => false,
    });
    await command.execute("/shop", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("/shop drink");
    expect(message).not.toContain("/shop drug");
  });

  test("/shop drink lista licores", async () => {
    const command = new ShopCommand();
    await command.execute("/shop drink", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Jugo Hit");
    expect(message).toContain("Smirnoff de tamarindo");
    expect(message).toContain("$ 50.000");
  });

  test("/shop buy drink compra licor", async () => {
    debit.mockResolvedValue({ balance: 500 });
    addPotion.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy drink 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 3_500);
    expect(addPotion).toHaveBeenCalledWith(GROUP, SENDER, "jugo-hit", 1);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("Jugo Hit"),
      [SENDER],
    );
  });

  test("/shop buy drink sin fondos", async () => {
    debit.mockResolvedValue(null);
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy drink 5", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 50_000);
    expect(addPotion).not.toHaveBeenCalled();
  });

  test("/shop drug lista drogas", async () => {
    const command = new ShopCommand();
    await command.execute("/shop drug", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Perico");
    expect(message).toContain("Tusi");
    expect(message).toContain("Popper");
    expect(message).toContain("Happy Brownies");
    expect(message).toContain("$ 500");
    expect(message).toContain("$ 5.000");
  });

  test("/shop buy drug compra droga", async () => {
    debit.mockResolvedValue({ balance: 1000 });
    addDrug.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy drug 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 5_000);
    expect(addDrug).toHaveBeenCalledWith(GROUP, SENDER, "perico", 1);
  });

  test("/shop sword muestra solo el nivel del jugador", async () => {
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop sword", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Nivel 1");
    expect(message).toContain("La chancla de mamá");
    expect(message).toContain("$ 700");
    expect(message).toContain("desbloquear el nivel 2");
    expect(message).not.toContain("Nivel 2");
    expect(message.split("\n").length).toBeLessThan(25);
  });

  test("/shop sword <n> no lista niveles bloqueados", async () => {
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop sword 5", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("🔒 El nivel 5 está bloqueado");
    expect(message).not.toContain("$");
  });

  test("/shop buy sword compra y pone en la mano", async () => {
    debit.mockResolvedValue({ balance: 5000 });
    equipWeapon.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy sword 1 1", GROUP, SENDER);

    expect(equipWeapon).toHaveBeenCalledWith(
      GROUP,
      SENDER,
      "la-chancla-de-mama-cultura-pop-memes",
    );
  });

  test("/shop buy sword permite otra arma del nivel 1", async () => {
    debit.mockResolvedValue({ balance: 5000 });
    equipWeapon.mockResolvedValue({});
    findOrCreatePlayer.mockResolvedValue({ ownedWeaponIds: [] });
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy sword 1 2", GROUP, SENDER);

    expect(debit).toHaveBeenCalled();
    expect(equipWeapon).toHaveBeenCalled();
  });

  test("/shop buy sword rechaza un nivel todavía bloqueado", async () => {
    findOrCreatePlayer.mockResolvedValue({ ownedWeaponIds: [] });
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy sword 2 1", GROUP, SENDER);

    expect(debit).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/Desbloquea el nivel 2[\s\S]*nivel 1/),
      [SENDER],
    );
  });

  test("/shop luxury con catálogo vacío", async () => {
    const command = new ShopCommand(fakeWallet, fakeServices, []);
    await command.execute("/shop luxury", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Aún no hay lujos");
  });

  test("/shop buy luxury compra y debita", async () => {
    debit.mockResolvedValue({ balance: 500 });
    addLuxury.mockResolvedValue({ ownedLuxuryIds: ["r1"] });
    const command = new ShopCommand(fakeWallet, fakeServices, LUXURY_FIXTURE);
    await command.execute("/shop buy luxury moto 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 1_000);
    expect(addLuxury).toHaveBeenCalledWith(GROUP, SENDER, "r1");
  });

  test("/shop buy luxury sin fondos", async () => {
    debit.mockResolvedValue(null);
    const command = new ShopCommand(fakeWallet, fakeServices, LUXURY_FIXTURE);
    await command.execute("/shop buy luxury moto 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 1_000);
    expect(addLuxury).not.toHaveBeenCalled();
  });

  test("/shop buy luxury rechaza recomprar el mismo objeto", async () => {
    findOrCreatePlayer.mockResolvedValue({ ownedLuxuryIds: ["r1"] });
    const command = new ShopCommand(fakeWallet, fakeServices, LUXURY_FIXTURE);
    await command.execute("/shop buy luxury moto 1", GROUP, SENDER);

    expect(debit).not.toHaveBeenCalled();
    expect(addLuxury).not.toHaveBeenCalled();
  });

  test("/shop buy luxury permite otro objeto de la misma clase", async () => {
    findOrCreatePlayer.mockResolvedValue({ ownedLuxuryIds: ["r1"] });
    debit.mockResolvedValue({ balance: 200 });
    addLuxury.mockResolvedValue({ ownedLuxuryIds: ["r1", "ninja"] });
    const command = new ShopCommand(fakeWallet, fakeServices, LUXURY_FIXTURE);
    await command.execute("/shop buy luxury moto 2", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 800);
    expect(addLuxury).toHaveBeenCalledWith(GROUP, SENDER, "ninja");
  });

  test("/shop sell luxury acredita el 90%", async () => {
    findOrCreatePlayer.mockResolvedValue({ ownedLuxuryIds: ["r1"] });
    removeLuxury.mockResolvedValue({ ownedLuxuryIds: [] });
    credit.mockResolvedValue({ balance: 900 });
    const command = new ShopCommand(fakeWallet, fakeServices, LUXURY_FIXTURE);
    await command.execute("/shop sell luxury moto 1", GROUP, SENDER);

    expect(removeLuxury).toHaveBeenCalledWith(GROUP, SENDER, "r1");
    expect(credit).toHaveBeenCalledWith(GROUP, SENDER, 900);
    expect(debit).not.toHaveBeenCalled();
  });

  test("/shop sell luxury no vende lo que no tienes", async () => {
    findOrCreatePlayer.mockResolvedValue({ ownedLuxuryIds: [] });
    const command = new ShopCommand(fakeWallet, fakeServices, LUXURY_FIXTURE);
    await command.execute("/shop sell luxury moto 1", GROUP, SENDER);

    expect(removeLuxury).not.toHaveBeenCalled();
    expect(credit).not.toHaveBeenCalled();
  });

  test("/shop fish lista cañas y yunque", async () => {
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop fish", GROUP, SENDER);

    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Caña de madera");
    expect(message).toContain("yunque");
    expect(message).toContain("/shop buy fish rod");
  });

  test("/shop buy fish rod compra y equipa", async () => {
    debit.mockResolvedValue({ balance: 200 });
    setFishingRod.mockResolvedValue({});
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy fish rod 1", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 1_500);
    expect(setFishingRod).toHaveBeenCalledWith(GROUP, SENDER, "rod-wood");
  });

  test("/shop buy fish anvil compra una vez", async () => {
    debit.mockResolvedValue({ balance: 100 });
    setHasAnvil.mockResolvedValue({ hasAnvil: true });
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy fish anvil", GROUP, SENDER);

    expect(debit).toHaveBeenCalledWith(GROUP, SENDER, 25_000);
    expect(setHasAnvil).toHaveBeenCalledWith(GROUP, SENDER);
  });

  test("/shop buy fish anvil rechaza si ya lo tiene", async () => {
    getProfile.mockResolvedValue({ hasAnvil: true, fish: [] });
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop buy fish anvil", GROUP, SENDER);

    expect(debit).not.toHaveBeenCalled();
    expect(setHasAnvil).not.toHaveBeenCalled();
  });

  test("/shop sell fish all acredita el botín", async () => {
    clearFishLoot.mockResolvedValue({
      removed: [{ id: "raw-cod", qty: 2 }],
      profile: {},
    });
    credit.mockResolvedValue({ balance: 106 });
    const command = new ShopCommand(fakeWallet, fakeServices);
    await command.execute("/shop sell fish all", GROUP, SENDER);

    expect(clearFishLoot).toHaveBeenCalledWith(GROUP, SENDER);
    expect(credit).toHaveBeenCalledWith(GROUP, SENDER, 106);
  });
});
