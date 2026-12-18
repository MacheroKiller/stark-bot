import { clampHp, roundHp } from "../../../core/player/body-parts";
import {
  isHpRegenerating,
  nextDayStartInBogota,
  regeneratedHp,
} from "../../../core/player/hp-regen";
import {
  DEFAULT_PLAYER_HP,
  type User,
} from "../../interfaces/user.interface";
import { getUserCollection } from "../../models/user.model";

const CLEAR_HP_REGEN = {
  hpRegenUntil: "" as const,
  hpRegenFrom: "" as const,
  hpRegenStartHp: "" as const,
};

type EnsurePlayer = (
  groupWhatsappId: string,
  whatsappId: string,
) => Promise<User>;

export async function materializeHp(
  user: User,
  now: Date = new Date(),
): Promise<User> {
  const until = user.hpRegenUntil ? new Date(user.hpRegenUntil) : null;

  if (user.hp <= 0 && !until) {
    return beginHpRegen(user.groupWhatsappId, user.whatsappId, now);
  }

  if (!until) return user;

  if (now.getTime() >= until.getTime()) {
    const restored = await getUserCollection().findOneAndUpdate(
      { whatsappId: user.whatsappId, groupWhatsappId: user.groupWhatsappId },
      {
        $set: { hp: DEFAULT_PLAYER_HP },
        $unset: CLEAR_HP_REGEN,
      },
      { returnDocument: "after" },
    );
    return restored ?? { ...user, hp: DEFAULT_PLAYER_HP, hpRegenUntil: null };
  }

  const from = user.hpRegenFrom ? new Date(user.hpRegenFrom) : now;
  const startHp =
    typeof user.hpRegenStartHp === "number" ? user.hpRegenStartHp : user.hp;
  const hp = regeneratedHp(startHp, from, until, now);
  if (hp === user.hp) return user;

  const updated = await getUserCollection().findOneAndUpdate(
    { whatsappId: user.whatsappId, groupWhatsappId: user.groupWhatsappId },
    { $set: { hp } },
    { returnDocument: "after" },
  );
  return updated ?? { ...user, hp };
}

async function beginHpRegen(
  groupWhatsappId: string,
  whatsappId: string,
  now: Date,
): Promise<User> {
  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    {
      $set: {
        hp: 0,
        hpRegenFrom: now,
        hpRegenUntil: nextDayStartInBogota(now),
        hpRegenStartHp: 0,
      },
    },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to beginHpRegen for ${whatsappId} in ${groupWhatsappId}`,
    );
  }

  return user;
}

export async function damageHp(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  amount: number,
  now: Date = new Date(),
): Promise<User> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Invalid damage amount: ${amount}`);
  }

  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const nextHp = clampHp(roundHp(player.hp - amount));

  if (nextHp <= 0) {
    return beginHpRegen(groupWhatsappId, whatsappId, now);
  }

  const regenerating = isHpRegenerating(player.hpRegenUntil, now);
  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    regenerating
      ? {
          $set: {
            hp: nextHp,
            hpRegenFrom: now,
            hpRegenStartHp: nextHp,
          },
        }
      : { $set: { hp: nextHp } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to damageHp for ${whatsappId} in ${groupWhatsappId}`,
    );
  }

  return user;
}

export async function healHp(
  ensurePlayer: EnsurePlayer,
  groupWhatsappId: string,
  whatsappId: string,
  amount: number,
  now: Date = new Date(),
): Promise<User> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Invalid heal amount: ${amount}`);
  }

  const player = await ensurePlayer(groupWhatsappId, whatsappId);
  const nextHp = clampHp(roundHp(player.hp + amount));
  const regenerating = isHpRegenerating(player.hpRegenUntil, now);

  const update =
    nextHp >= DEFAULT_PLAYER_HP
      ? {
          $set: { hp: nextHp },
          $unset: CLEAR_HP_REGEN,
        }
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

  const user = await getUserCollection().findOneAndUpdate(
    { whatsappId, groupWhatsappId },
    update,
    { returnDocument: "after" },
  );

  if (!user) {
    throw new Error(
      `Failed to healHp for ${whatsappId} in ${groupWhatsappId}`,
    );
  }

  return user;
}
