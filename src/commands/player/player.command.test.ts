import { describe, expect, mock, test } from "bun:test";
import { getWeaponsByTier } from "../../core/player/weapons.catalog";
import { PlayerCommand } from "./player.command";

const GROUP = "120363000000000001@g.us";
const ME = "573000000001@s.whatsapp.net";
const OTHER = "573000000002@s.whatsapp.net";

const sword = getWeaponsByTier(3)[0]!;

function setup(overrides: { player?: unknown; fishing?: unknown } = {}) {
  const send = mock(async (_g: string, _t: string, _m?: string[]) => {});
  const findPlayer = mock(async () =>
    overrides.player === undefined
      ? {
          hp: 74,
          inventory: { potions: [{ id: "p1", qty: 3 }], drugs: [] },
          equippedWeaponId: sword.id,
          ownedWeaponIds: ["a", "b"],
          ownedLuxuryIds: [],
        }
      : overrides.player,
  );
  const findProfile = mock(async () =>
    overrides.fishing === undefined
      ? {
          rodId: "rod-gold",
          rodEnchantments: { luckOfTheSea: 2, lure: 0 },
          hasAnvil: true,
          xp: 120,
        }
      : overrides.fishing,
  );
  const command = new PlayerCommand(
    { findPlayer } as never,
    { findProfile } as never,
    { findWallet: async () => ({ balance: 2500 }) } as never,
    {
      findUser: async () => ({ totalMessagesSent: 40 }),
      findUserPositionList: async () => new Map([[ME, 4]]),
    } as never,
    {
      findByWhatsappId: async () => ({ casinoEnabled: true }),
      isCasinoEnabled: (g: { casinoEnabled?: boolean } | null) =>
        g?.casinoEnabled === true,
    } as never,
    send,
  );
  const text = () => send.mock.calls[0]![1];
  return { command, send, findPlayer, findProfile, text };
}

describe("PlayerCommand", () => {
  test("/player muestra todo en un mensaje corto", async () => {
    const { command, text } = setup();
    await command.execute("/player", GROUP, ME);

    const message = text();
    expect(message).toContain("HP: *74/100* · listo para pelear");
    expect(message).toContain(`*${sword.name}* (nivel 3) · 2 compradas`);
    expect(message).toContain("Licores: 3 · 💊 Drogas: 0");
    expect(message).toContain("Balance: *$ 2.500*");
    expect(message).toContain("Caña: *Caña de oro* (Luck II)");
    expect(message).toContain("yunque ✅");
    expect(message).toContain("Mensajes: 40 (puesto #4)");
    expect(message.split("\n").length).toBeLessThanOrEqual(12);
  });

  test("/player @user consulta al mencionado", async () => {
    const { command, findPlayer, send } = setup();
    await command.execute("/player @x", GROUP, ME, {
      message: {
        extendedTextMessage: { contextInfo: { mentionedJid: [OTHER] } },
      },
    } as never);

    expect(findPlayer).toHaveBeenCalledWith(GROUP, OTHER);
    expect(send.mock.calls[0]![2]).toEqual([OTHER]);
  });

  test("alguien que nunca jugó sale con los valores iniciales", async () => {
    const { command, text } = setup({ player: null, fishing: null });
    await command.execute("/player", GROUP, ME);

    expect(text()).toContain("HP: *100/100*");
    expect(text()).toContain("Sin espada en la mano");
    expect(text()).toContain("Todavía no pesca");
  });

  test("fuera de combate dice cuándo vuelve", async () => {
    const { command, text } = setup({
      player: {
        hp: 10,
        hpRegenUntil: new Date(Date.now() + 3_600_000),
        hpRegenFrom: new Date(Date.now() - 600_000),
        hpRegenStartHp: 0,
        inventory: { potions: [], drugs: [] },
        ownedWeaponIds: [],
        ownedLuxuryIds: [],
      },
    });
    await command.execute("/player", GROUP, ME);

    expect(text()).toContain("💀 fuera de combate (vuelve en ~");
  });

  test("argumentos inválidos muestran el uso", async () => {
    const { command, text, findPlayer } = setup();
    await command.execute("/player help", GROUP, ME);

    expect(text()).toContain("`/player @user`");
    expect(findPlayer).not.toHaveBeenCalled();
  });
});
