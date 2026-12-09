import type { proto } from "baileys";
import {
  resolveAttack as defaultResolveAttack,
  type ResolveAttackInput,
  type HitOutcome,
} from "../../core/player/attack.engine";
import { attackCooldown } from "../../core/player/attack.cooldown";
import {
  applyGainMultiplier,
  drugBuffs,
} from "../../core/player/drug-buffs";
import { formatHpHearts } from "./hp.command";
import { getWeaponById } from "../../core/player/weapons.catalog";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupJid, removeLidSuffix } from "../../shared/utils/jid/jid";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

type ResolveAttackFn = (input: ResolveAttackInput) => HitOutcome;

const USAGE = [
  "⚔️ *Attack usage*",
  "• `/attack @user` — attack with the sword in your hand",
  "• `/shop buy sword <nivel> <n>` — buy a sword first",
].join("\n");

export class AttackCommand implements CommandHandler {
  command = Commands.ATTACK;
  description = "Attack a player with the sword in your hand";

  constructor(
    private readonly userService: UserService = new UserService(),
    private readonly walletService: WalletService = new WalletService(),
    private readonly resolveAttack: ResolveAttackFn = defaultResolveAttack,
  ) {}

  async execute(
    _message: string,
    groupSender: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!isGroupJid(groupSender)) {
      await sendMessageToGroup(
        groupSender,
        "This command only works inside a group.\n" + USAGE,
      );
      return;
    }

    const targetJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

    if (!targetJid) {
      await sendMessageToGroup(groupSender, USAGE);
      return;
    }

    if (targetJid === userSender) {
      await sendMessageToGroup(
        groupSender,
        "No puedes atacarte a ti mismo.",
      );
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

    const attacker = await this.userService.findOrCreatePlayer(
      groupSender,
      userSender,
    );
    const handItem = attacker.inventory.hand[0];
    const weapon = handItem ? getWeaponById(handItem.id) : undefined;

    if (!weapon) {
      attackCooldown.release(groupSender, userSender);
      await sendMessageToGroup(
        groupSender,
        `⚔️ @${removeLidSuffix(userSender)} no tiene una espada en la mano. Compra una con \`/shop buy sword <nivel> <n>\`.`,
        [userSender],
      );
      return;
    }

    const victim = await this.userService.findOrCreatePlayer(
      groupSender,
      targetJid,
    );
    const victimHand = victim.inventory.hand[0];
    const defenderWeapon = victimHand
      ? getWeaponById(victimHand.id)
      : undefined;
    const defenderTier = defenderWeapon?.tier ?? null;

    const victimWallet = await this.walletService.findOrCreate(
      groupSender,
      targetJid,
    );

    const popperActive = drugBuffs.has(groupSender, userSender, "attack_x5");
    const outcome = this.resolveAttack({
      attackerTier: weapon.tier,
      victimBalance: victimWallet.balance,
      defenderTier,
      hitSuccessMultiplier: popperActive ? 5 : 1,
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

      const damaged = await this.userService.damageHp(
        groupSender,
        userSender,
        outcome.counter.counterDamage,
      );
      const defName = defenderWeapon?.name ?? "su arma";

      lines.push(
        `💥 ${victimTag} contraatacó con *${defName}* en *${outcome.counter.counterPart.name}* (−${outcome.counter.counterDamage} HP).`,
        "",
        `${attackerTag}`,
        formatHpHearts(damaged.hp),
      );

      await sendMessageToGroup(groupSender, lines.join("\n"), mentions);
      return;
    }

    const lines = [
      `⚔️ ${attackerTag} atacó a ${victimTag} con *${weapon.name}*!`,
    ];

    if (outcome.stoleMoney && outcome.stealAmount > 0) {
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
            ? `💰 Robó *${outcome.stealAmount}* → *${gain}* con Perico (balance: *${credited.balance}*).`
            : `💰 Robó *${outcome.stealAmount}* (balance atacante: *${credited.balance}*).`,
        );
      } else {
        lines.push("💰 Intentó robar, pero la víctima no tenía fondos.");
      }
    } else {
      lines.push("💰 No logró robar dinero.");
    }

    if (outcome.dealtHp && outcome.hitPart) {
      const damaged = await this.userService.damageHp(
        groupSender,
        targetJid,
        outcome.hitDamage,
      );
      lines.push(
        `🩸 Golpe en *${outcome.hitPart.name}* (−${outcome.hitDamage} HP).`,
        "",
        `${victimTag}`,
        formatHpHearts(damaged.hp),
      );
    } else {
      lines.push("🩸 No logró quitar vida.");
    }

    await sendMessageToGroup(groupSender, lines.join("\n"), mentions);
  }
}
