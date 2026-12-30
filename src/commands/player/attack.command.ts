import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import {
  resolveAttack as defaultResolveAttack,
  type ResolveAttackInput,
  type HitOutcome,
} from "../../core/player/attack.engine";
import { attackCooldown } from "../../core/player/attack.cooldown";
import { applyGainMultiplier, drugBuffs } from "../../core/player/drug-buffs";
import { canFight, combatReadyNote } from "../../core/player/hp-regen";
import { formatHpHearts } from "./hp.command";
import {
  getWeaponById,
  getWeaponCatalogIndex,
} from "../../core/player/weapons.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { CombatService } from "../../database/services/CombatService/combat.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

type ResolveAttackFn = (input: ResolveAttackInput) => HitOutcome;

const USAGE = [
  "*Ataque*",
  "",
  "`/attack @user` — atacar con la espada en la mano",
  "",
  "Más ayuda: `/help player`",
].join("\n");

export class AttackCommand implements CommandHandler {
  command = Commands.ATTACK;
  description = "Attack a player with the sword in your hand";

  constructor(
    private readonly players: PlayerService = new PlayerService(),
    private readonly combat: CombatService = new CombatService(),
    private readonly walletService: WalletService = new WalletService(),
    private readonly resolveAttack: ResolveAttackFn = defaultResolveAttack,
  ) {}

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE))) return;

    const targetJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (!targetJid) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    if (targetJid === userSender) {
      await sendMessageToGroup(groupSender, "No puedes atacarte a ti mismo.");
      return;
    }

    if (!attackCooldown.tryAcquire(groupSender, userSender)) {
      const secs = Math.ceil(
        attackCooldown.remainingMs(groupSender, userSender) / 1000,
      );
      await sendMessageToGroup(
        groupSender,
        `⏳ @${removeLidSuffix(userSender)} espera *${secs}s* para atacar de nuevo.`,
        [userSender],
      );
      return;
    }

    if (drugBuffs.has(groupSender, targetJid, "untouchable")) {
      attackCooldown.release(groupSender, userSender);
      await sendMessageToGroup(
        groupSender,
        `💊 @${removeLidSuffix(targetJid)} está bajo efecto de *Tusi* y no puede ser atacado.`,
        [userSender, targetJid],
      );
      return;
    }

    const attacker = await this.players.findOrCreatePlayer(
      groupSender,
      userSender,
    );

    if (!canFight(attacker)) {
      attackCooldown.release(groupSender, userSender);
      await sendMessageToGroup(
        groupSender,
        `💀 @${removeLidSuffix(userSender)} está fuera de combate (${attacker.hp} HP).\n${combatReadyNote(attacker)}`,
        [userSender],
      );
      return;
    }

    const weapon = attacker.equippedWeaponId
      ? getWeaponById(attacker.equippedWeaponId)
      : undefined;

    if (!weapon) {
      attackCooldown.release(groupSender, userSender);
      await sendMessageToGroup(
        groupSender,
        `⚔️ @${removeLidSuffix(userSender)} no tiene una espada en la mano. Compra una con \`/shop buy sword <tier> <n>\`.`,
        [userSender],
      );
      return;
    }

    const victim = await this.players.findOrCreatePlayer(
      groupSender,
      targetJid,
    );

    if (!canFight(victim)) {
      attackCooldown.release(groupSender, userSender);
      await sendMessageToGroup(
        groupSender,
        `💀 @${removeLidSuffix(targetJid)} está fuera de combate y no puede ser atacado (${victim.hp} HP).\n${combatReadyNote(victim)}`,
        [userSender, targetJid],
      );
      return;
    }
    const defenderWeapon = victim.equippedWeaponId
      ? getWeaponById(victim.equippedWeaponId)
      : undefined;
    const defenderTier = defenderWeapon?.tier ?? null;

    const victimWallet = await this.walletService.findOrCreate(
      groupSender,
      targetJid,
    );

    const popperActive = drugBuffs.has(groupSender, userSender, "attack_x5");
    const outcome = this.resolveAttack({
      attackerTier: weapon.tier,
      attackerIndex: getWeaponCatalogIndex(weapon.id),
      victimBalance: victimWallet.balance,
      defenderTier,
      defenderIndex: defenderWeapon
        ? getWeaponCatalogIndex(defenderWeapon.id)
        : null,
      hitSuccessBonus: popperActive ? 0.25 : 0,
      hitSuccessCap: popperActive ? 0.95 : 1,
    });

    const attackerTag = `@${removeLidSuffix(userSender)}`;
    const victimTag = `@${removeLidSuffix(targetJid)}`;
    const mentions = [userSender, targetJid];

    if (outcome.kind === "miss") {
      const lines = [
        `🛡️ ${attackerTag} falló el ataque a ${victimTag} con *${weapon.name}*.`,
      ];

      if (!outcome.counter.happened) {
        if (outcome.counter.reason === "unarmed") {
          lines.push(
            `${victimTag} no tenía arma en la mano, así que no pudo contraatacar.`,
          );
        } else {
          const defName = defenderWeapon?.name ?? "su arma";
          lines.push(
            `${victimTag} intentó contraatacar con *${defName}*, pero también falló.`,
          );
        }
        lines.push("🤝 *Empate* — ninguno pierde vida.");

        await sendMessageToGroup(groupSender, lines.join("\n"), mentions);
        return;
      }

      const damaged = await this.combat.damageHp(
        groupSender,
        userSender,
        outcome.counter.counterDamage,
      );
      const defName = defenderWeapon?.name ?? "su arma";
      const knockedOut = damaged.hp <= 0 && attacker.hp > 0;

      lines.push(
        `💥 ${victimTag} contraatacó con *${defName}* en *${outcome.counter.counterPart.name}* (−${outcome.counter.counterDamage} HP).`,
      );

      if (knockedOut) {
        await this.appendFullSteal(lines, groupSender, userSender, targetJid);
      }

      lines.push("", `${attackerTag}`, formatHpHearts(damaged.hp));
      if (knockedOut) {
        lines.push(
          `💀 ${attackerTag} quedó sin vida. ${combatReadyNote(damaged)}`,
        );
      }

      await sendMessageToGroup(groupSender, lines.join("\n"), mentions);
      return;
    }

    const lines = [
      `⚔️ ${attackerTag} atacó a ${victimTag} con *${weapon.name}*!`,
    ];

    const damaged =
      outcome.dealtHp && outcome.hitPart
        ? await this.combat.damageHp(groupSender, targetJid, outcome.hitDamage)
        : null;
    const knockedOut = Boolean(damaged && damaged.hp <= 0 && victim.hp > 0);

    if (knockedOut) {
      await this.appendFullSteal(lines, groupSender, targetJid, userSender);
    } else if (outcome.stoleMoney && outcome.stealAmount > 0) {
      const debited = await this.walletService.debit(
        groupSender,
        targetJid,
        outcome.stealAmount,
      );
      if (debited) {
        const perico = drugBuffs.has(groupSender, userSender, "gain_x2");
        const gain = applyGainMultiplier(outcome.stealAmount, perico);
        const credited = await this.walletService.credit(
          groupSender,
          userSender,
          gain,
        );
        lines.push(
          perico
            ? `💰 Robó *${formatCopCurrency(outcome.stealAmount)}* → *${formatCopCurrency(gain)}* con Perico (balance: *${formatCopCurrency(credited.balance)}*).`
            : `💰 Robó *${formatCopCurrency(outcome.stealAmount)}* (balance atacante: *${formatCopCurrency(credited.balance)}*).`,
        );
      } else {
        lines.push("💰 Intentó robar, pero la víctima no tenía fondos.");
      }
    } else {
      lines.push("💰 No logró robar dinero.");
    }

    if (damaged && outcome.hitPart) {
      lines.push(
        `🩸 Golpe en *${outcome.hitPart.name}* (−${outcome.hitDamage} HP).`,
        "",
        `${victimTag}`,
        formatHpHearts(damaged.hp),
      );
      if (knockedOut) {
        lines.push(
          `💀 ${victimTag} quedó sin vida. ${combatReadyNote(damaged)}`,
        );
      }
    } else {
      lines.push("🩸 No logró quitar vida.");
    }

    await sendMessageToGroup(groupSender, lines.join("\n"), mentions);
  }

  private async appendFullSteal(
    lines: string[],
    groupSender: string,
    fromJid: string,
    toJid: string,
  ): Promise<void> {
    const stolen = await this.walletService.takeAllBalance(
      groupSender,
      fromJid,
    );
    if (stolen <= 0) {
      lines.push("💰 Quedó sin vida y no tenía dinero para robar.");
      return;
    }

    const perico = drugBuffs.has(groupSender, toJid, "gain_x2");
    const gain = applyGainMultiplier(stolen, perico);
    const credited = await this.walletService.credit(groupSender, toJid, gain);
    lines.push(
      perico
        ? `💰 Robó todo el dinero: *${formatCopCurrency(stolen)}* → *${formatCopCurrency(gain)}* con Perico (balance: *${formatCopCurrency(credited.balance)}*).`
        : `💰 Robó todo el dinero: *${formatCopCurrency(stolen)}* (balance: *${formatCopCurrency(credited.balance)}*).`,
    );
  }
}
