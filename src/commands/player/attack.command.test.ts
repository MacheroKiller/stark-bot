import { beforeEach, describe, expect, mock, test } from "bun:test";
import { drugBuffs } from "../../core/player/drug-buffs";
import type { CombatService } from "../../database/services/CombatService/combat.service";
import type { PlayerService } from "../../database/services/PlayerService/player.service";
import type { WalletService } from "../../database/services/WalletService/wallet.service";

const sendMessageToGroup = mock();
const findOrCreatePlayer = mock();
const damageHp = mock();
const findOrCreate = mock();
const debit = mock();
const credit = mock();
const takeAllBalance = mock();
const tryAcquire = mock();
const remainingMs = mock();
const release = mock();
const resolveAttack = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

mock.module("../../core/player/attack.cooldown", () => ({
  attackCooldown: { tryAcquire, remainingMs, release },
  ATTACK_COOLDOWN_MS: 15_000,
}));

const { AttackCommand } = await import("./attack.command");

const GROUP = "123-456@g.us";
const ATTACKER = "573001111111@s.whatsapp.net";
const VICTIM = "573002222222@s.whatsapp.net";

const fakePlayers = { findOrCreatePlayer } as unknown as PlayerService;
const fakeCombat = { damageHp } as unknown as CombatService;

const fakeWalletService = {
  findOrCreate,
  debit,
  credit,
  takeAllBalance,
} as unknown as WalletService;

function newCommand() {
  return new AttackCommand(
    fakePlayers,
    fakeCombat,
    fakeWalletService,
    resolveAttack,
  );
}

function msgWithMention(jid: string) {
  return {
    message: {
      extendedTextMessage: {
        contextInfo: { mentionedJid: [jid] },
      },
    },
  } as any;
}

describe("AttackCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
    damageHp.mockReset();
    findOrCreate.mockReset();
    debit.mockReset();
    credit.mockReset();
    takeAllBalance.mockReset();
    tryAcquire.mockReset();
    remainingMs.mockReset();
    release.mockReset();
    resolveAttack.mockReset();
    tryAcquire.mockReturnValue(true);
    drugBuffs.clear();
  });

  test("pide mención si falta target", async () => {
    const command = newCommand();
    await command.execute("/attack", GROUP, ATTACKER);

    expect(tryAcquire).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("/attack @user"),
    );
  });

  test("rechaza autoataque", async () => {
    const command = newCommand();
    await command.execute(
      "/attack @me",
      GROUP,
      ATTACKER,
      msgWithMention(ATTACKER),
    );

    expect(tryAcquire).not.toHaveBeenCalled();
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("ti mismo"),
    );
  });

  test("sin espada libera cooldown y rechaza", async () => {
    findOrCreatePlayer.mockResolvedValue({
      equippedWeaponId: null,
      hp: 100,
    });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(release).toHaveBeenCalledWith(GROUP, ATTACKER);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("no tiene una espada"),
      [ATTACKER],
    );
  });

  test("miss con contraataque fallido queda en empate", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      });
    findOrCreate.mockResolvedValue({ balance: 500 });
    resolveAttack.mockReturnValue({
      kind: "miss",
      counter: { happened: false, reason: "failed" },
    });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(damageHp).not.toHaveBeenCalled();
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("también falló");
    expect(message).toContain("Empate");
  });

  test("miss sin arma en víctima no contraataca", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: null,
        hp: 100,
      });
    findOrCreate.mockResolvedValue({ balance: 500 });
    resolveAttack.mockReturnValue({
      kind: "miss",
      counter: { happened: false, reason: "unarmed" },
    });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(resolveAttack).toHaveBeenCalledWith(
      expect.objectContaining({ defenderTier: null }),
    );
    expect(damageHp).not.toHaveBeenCalled();
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("no tenía arma");
    expect(message).toContain("Empate");
  });

  test("miss con contraataque aplica daño al atacante", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: "la-espada-del-infinito-sword-of-a-thousand-truths",
        hp: 100,
      });
    findOrCreate.mockResolvedValue({ balance: 500 });
    resolveAttack.mockReturnValue({
      kind: "miss",
      counter: {
        happened: true,
        counterPart: { id: "arm", name: "el brazo", damage: 1, weight: 1 },
        counterDamage: 1,
      },
    });
    damageHp.mockResolvedValue({ hp: 99 });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(damageHp).toHaveBeenCalledWith(GROUP, ATTACKER, 1);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringMatching(/contraatacó[\s\S]*el brazo/),
      [ATTACKER, VICTIM],
    );
  });

  test("hit puede robar y quitar vida", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: null,
        hp: 100,
      });
    findOrCreate.mockResolvedValue({ balance: 1000 });
    resolveAttack.mockReturnValue({
      kind: "hit",
      stoleMoney: true,
      stealAmount: 50,
      dealtHp: true,
      hitPart: { id: "arm", name: "el brazo", damage: 1, weight: 1 },
      hitDamage: 1,
    });
    debit.mockResolvedValue({ balance: 950 });
    credit.mockResolvedValue({ balance: 1050 });
    damageHp.mockResolvedValue({ hp: 99 });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(debit).toHaveBeenCalledWith(GROUP, VICTIM, 50);
    expect(credit).toHaveBeenCalledWith(GROUP, ATTACKER, 50);
    expect(damageHp).toHaveBeenCalledWith(GROUP, VICTIM, 1);
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Robó *$ 50*");
    expect(message).toContain("el brazo");
    expect(takeAllBalance).not.toHaveBeenCalled();
  });

  test("si deja sin vida roba todo el dinero", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: null,
        hp: 1,
      });
    findOrCreate.mockResolvedValue({ balance: 1000 });
    resolveAttack.mockReturnValue({
      kind: "hit",
      stoleMoney: true,
      stealAmount: 50,
      dealtHp: true,
      hitPart: { id: "arm", name: "el brazo", damage: 1, weight: 1 },
      hitDamage: 1,
    });
    damageHp.mockResolvedValue({ hp: 0 });
    takeAllBalance.mockResolvedValue(1000);
    credit.mockResolvedValue({ balance: 2000 });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(damageHp).toHaveBeenCalledWith(GROUP, VICTIM, 1);
    expect(takeAllBalance).toHaveBeenCalledWith(GROUP, VICTIM);
    expect(credit).toHaveBeenCalledWith(GROUP, ATTACKER, 1000);
    expect(debit).not.toHaveBeenCalled();
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Robó todo el dinero: *$ 1.000*");
    expect(message).toContain("quedó sin vida");
    expect(message).toContain("Vuelve a pelear con 30 HP");
  });

  test("no ataca a quien está sin vida", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: null,
        hp: 0,
      });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(resolveAttack).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledWith(GROUP, ATTACKER);
    expect(sendMessageToGroup).toHaveBeenCalledWith(
      GROUP,
      expect.stringContaining("no puede ser atacado"),
      [ATTACKER, VICTIM],
    );
  });

  const regenerating = (hp: number) => ({
    hp,
    hpRegenUntil: new Date(Date.now() + 3_600_000),
    hpRegenFrom: new Date(Date.now() - 3_600_000),
    hpRegenStartHp: 0,
  });

  test("recuperándose con menos de 30 HP no puede atacar", async () => {
    findOrCreatePlayer.mockResolvedValueOnce({
      equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
      ...regenerating(29),
    });

    await newCommand().execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(resolveAttack).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledWith(GROUP, ATTACKER);
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("fuera de combate");
    expect(message).toContain("en ~");
  });

  test("recuperándose con menos de 30 HP no puede ser atacado", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 100,
      })
      .mockResolvedValueOnce({ equippedWeaponId: null, ...regenerating(12) });

    await newCommand().execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(resolveAttack).not.toHaveBeenCalled();
    expect(sendMessageToGroup.mock.calls[0]![1]).toContain(
      "no puede ser atacado",
    );
  });

  test("con 30 HP vuelve a pelear aunque siga regenerando", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        ...regenerating(30),
      })
      .mockResolvedValueOnce({ equippedWeaponId: null, ...regenerating(30) });
    findOrCreate.mockResolvedValue({ balance: 500 });
    resolveAttack.mockReturnValue({
      kind: "miss",
      counter: { happened: false, reason: "failed" },
    });

    await newCommand().execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(resolveAttack).toHaveBeenCalled();
  });

  test("contraataque que deja sin vida roba todo el dinero del atacante", async () => {
    findOrCreatePlayer
      .mockResolvedValueOnce({
        equippedWeaponId: "la-chancla-de-mama-cultura-pop-memes",
        hp: 1,
      })
      .mockResolvedValueOnce({
        equippedWeaponId: "la-espada-del-infinito-sword-of-a-thousand-truths",
        hp: 100,
      });
    findOrCreate.mockResolvedValue({ balance: 500 });
    resolveAttack.mockReturnValue({
      kind: "miss",
      counter: {
        happened: true,
        counterPart: { id: "arm", name: "el brazo", damage: 1, weight: 1 },
        counterDamage: 1,
      },
    });
    damageHp.mockResolvedValue({ hp: 0 });
    takeAllBalance.mockResolvedValue(800);
    credit.mockResolvedValue({ balance: 1300 });

    const command = newCommand();
    await command.execute(
      "/attack @x",
      GROUP,
      ATTACKER,
      msgWithMention(VICTIM),
    );

    expect(damageHp).toHaveBeenCalledWith(GROUP, ATTACKER, 1);
    expect(takeAllBalance).toHaveBeenCalledWith(GROUP, ATTACKER);
    expect(credit).toHaveBeenCalledWith(GROUP, VICTIM, 800);
    const message = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(message).toContain("Robó todo el dinero: *$ 800*");
    expect(message).toContain("quedó sin vida");
  });
});
