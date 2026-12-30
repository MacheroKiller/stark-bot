import { Service } from "../../../framework/container";
import { clampHp, roundHp } from "../../../core/player/body-parts";
import {
  isHpRegenerating,
  nextDayStartInBogota,
} from "../../../core/player/hp-regen";
import {
  DEFAULT_PLAYER_HP,
  type PlayerProfile,
} from "../../interfaces/player-profile.interface";
import { CLEAR_HP_REGEN, knockoutUpdate } from "../PlayerService/player.hp";
import { PlayerService } from "../PlayerService/player.service";

/** Combat state of a player: hit points and the weapon in hand. */
@Service(PlayerService)
export class CombatService {
  constructor(private readonly players: PlayerService = new PlayerService()) {}

  /**
   * Puts a catalog weapon in the player's hand (replacing the previous one)
   * and unlocks it in progressive purchase history.
   */
  async equipWeapon(
    groupWhatsappId: string,
    whatsappId: string,
    weaponId: string,
  ): Promise<PlayerProfile> {
    await this.players.findOrCreatePlayer(groupWhatsappId, whatsappId);

    return this.players.update(
      groupWhatsappId,
      whatsappId,
      {
        $set: { equippedWeaponId: weaponId },
        $addToSet: { ownedWeaponIds: weaponId },
      },
      "equipWeapon",
    );
  }

  /**
   * Subtracts HP (1 decimal) and clamps at 0.
   * Reaching 0 starts regeneration until the next Bogota day.
   */
  async damageHp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    now: Date = new Date(),
  ): Promise<PlayerProfile> {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid damage amount: ${amount}`);
    }

    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const nextHp = clampHp(roundHp(player.hp - amount));

    if (nextHp <= 0) {
      return this.players.update(
        groupWhatsappId,
        whatsappId,
        knockoutUpdate(now),
        "beginHpRegen",
      );
    }

    const regenerating = isHpRegenerating(player.hpRegenUntil, now);
    return this.players.update(
      groupWhatsappId,
      whatsappId,
      regenerating
        ? { $set: { hp: nextHp, hpRegenFrom: now, hpRegenStartHp: nextHp } }
        : { $set: { hp: nextHp } },
      "damageHp",
    );
  }

  /**
   * Adds HP (1 decimal) and clamps at max (100).
   * Full heal ends knockout regeneration.
   */
  async healHp(
    groupWhatsappId: string,
    whatsappId: string,
    amount: number,
    now: Date = new Date(),
  ): Promise<PlayerProfile> {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Invalid heal amount: ${amount}`);
    }

    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const nextHp = clampHp(roundHp(player.hp + amount));
    const regenerating = isHpRegenerating(player.hpRegenUntil, now);

    const update =
      nextHp >= DEFAULT_PLAYER_HP
        ? { $set: { hp: nextHp }, $unset: CLEAR_HP_REGEN }
        : regenerating || player.hp <= 0
          ? {
              $set: {
                hp: nextHp,
                hpRegenFrom: now,
                hpRegenStartHp: nextHp,
                ...(player.hpRegenUntil
                  ? {}
                  : { hpRegenUntil: nextDayStartInBogota(now) }),
              },
            }
          : { $set: { hp: nextHp } };

    return this.players.update(groupWhatsappId, whatsappId, update, "healHp");
  }
}
