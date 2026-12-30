import type { Collection, Filter, UpdateFilter } from "mongodb";
import { Service } from "../../../framework/container";
import { regeneratedHp } from "../../../core/player/hp-regen";
import {
  DEFAULT_PLAYER_HP,
  type PlayerProfile,
} from "../../interfaces/player-profile.interface";
import type { User } from "../../interfaces/user.interface";
import { getPlayerProfileCollection } from "../../models/player-profile.model";
import { getUserCollection } from "../../models/user.model";
import { insertProfileOnce } from "../profile-insert";
import {
  hasLegacyPlayer,
  isUntouchedProfile,
  LEGACY_PLAYER_PROJECTION,
  LEGACY_PLAYER_UNSET,
  type LegacyPlayerFields,
  mergePlayerProfiles,
  newPlayerProfile,
} from "./player.document";
import { CLEAR_HP_REGEN, knockoutUpdate } from "./player.hp";

export type PlayerProfileCollectionProvider = () => Collection<PlayerProfile>;
export type UserCollectionProvider = () => Collection<User>;

/** Moves a player's profile from one identity to another. */
export type PlayerRekey = (
  groupWhatsappId: string,
  from: string,
  to: string,
) => Promise<void>;

/** Optional fields a merge may leave out; they are unset on the kept doc. */
const OPTIONAL_FIELDS = [
  "equippedWeaponId",
  "hpRegenUntil",
  "hpRegenFrom",
  "hpRegenStartHp",
] as const;

/**
 * Owns `player_profiles` (HP, consumables, weapons, luxuries): creating
 * profiles, migrating the ones still stored on the user document and
 * writing to them. Combat and inventory services go through here instead
 * of touching the collection themselves.
 */
@Service()
export class PlayerService {
  constructor(
    private readonly profiles: PlayerProfileCollectionProvider = getPlayerProfileCollection,
    private readonly users: UserCollectionProvider = getUserCollection,
  ) {}

  /**
   * Returns the player's profile in a group, creating (or migrating) it
   * on first use and applying pending HP regeneration.
   */
  async findOrCreatePlayer(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<PlayerProfile> {
    const profile =
      (await this.findOrMigrate(groupWhatsappId, whatsappId)) ??
      (await insertProfileOnce(
        this.profiles(),
        newPlayerProfile(groupWhatsappId, whatsappId),
        "player profile",
      ));
    return this.materializeHp(profile);
  }

  /**
   * The stored profile, without creating one; `null` if the player never
   * played. Migrates legacy data like {@link findOrCreatePlayer}.
   */
  async findPlayer(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<PlayerProfile | null> {
    return this.findOrMigrate(groupWhatsappId, whatsappId);
  }

  /** Updates the profile and returns it; throws if it is missing. */
  async update(
    groupWhatsappId: string,
    whatsappId: string,
    update: UpdateFilter<PlayerProfile>,
    action: string,
  ): Promise<PlayerProfile> {
    const profile = await this.updateIf(
      groupWhatsappId,
      whatsappId,
      {},
      update,
    );
    if (!profile) {
      throw new Error(
        `Failed to ${action} for ${whatsappId} in ${groupWhatsappId}`,
      );
    }
    return profile;
  }

  /**
   * Updates the profile only if it also matches `condition`.
   * @returns The updated profile, or `null` if nothing matched.
   */
  async updateIf(
    groupWhatsappId: string,
    whatsappId: string,
    condition: Filter<PlayerProfile>,
    update: UpdateFilter<PlayerProfile>,
  ): Promise<PlayerProfile | null> {
    return this.profiles().findOneAndUpdate(
      { whatsappId, groupWhatsappId, ...condition },
      update,
      { returnDocument: "after" },
    );
  }

  /**
   * Moves the profile of `from` to `to` (LID → phone JID). If both exist they
   * are merged into `to`. Runs before the user documents are merged, so
   * legacy player data on either user document is migrated first.
   */
  async rekeyProfile(
    groupWhatsappId: string,
    from: string,
    to: string,
  ): Promise<void> {
    const donor = await this.findOrMigrate(groupWhatsappId, from);
    if (!donor) return;

    const keep = await this.findOrMigrate(groupWhatsappId, to);
    if (!keep) {
      await this.profiles().updateOne(
        { _id: donor._id },
        { $set: { whatsappId: to } },
      );
      return;
    }

    const merged = mergePlayerProfiles(keep, donor);
    const unset = OPTIONAL_FIELDS.filter((field) => !(field in merged));
    await this.profiles().updateOne(
      { _id: keep._id },
      {
        $set: merged,
        ...(unset.length > 0
          ? { $unset: Object.fromEntries(unset.map((f) => [f, ""])) }
          : {}),
      },
    );
    await this.profiles().deleteOne({ _id: donor._id });
  }

  /**
   * The stored profile, or one migrated from the user document's legacy
   * fields. `null` when there is neither, or when the legacy data was never
   * played with (it is removed from the user document without a profile).
   */
  private async findOrMigrate(
    groupWhatsappId: string,
    whatsappId: string,
  ): Promise<PlayerProfile | null> {
    const filter = { groupWhatsappId, whatsappId };
    const existing = await this.profiles().findOne(filter);
    if (existing) return existing;

    const legacy = (await this.users().findOne(filter, {
      projection: LEGACY_PLAYER_PROJECTION,
    })) as LegacyPlayerFields | null;
    if (!legacy || !hasLegacyPlayer(legacy)) return null;

    const candidate = newPlayerProfile(groupWhatsappId, whatsappId, legacy);
    const profile = isUntouchedProfile(candidate)
      ? null
      : await insertProfileOnce(this.profiles(), candidate, "player profile");
    await this.users().updateOne(
      { _id: legacy._id },
      { $unset: LEGACY_PLAYER_UNSET },
    );
    return profile;
  }

  /** Brings HP up to date with a knockout regeneration in progress. */
  private async materializeHp(
    player: PlayerProfile,
    now: Date = new Date(),
  ): Promise<PlayerProfile> {
    const { groupWhatsappId, whatsappId } = player;
    const until = player.hpRegenUntil ? new Date(player.hpRegenUntil) : null;

    if (player.hp <= 0 && !until) {
      return this.update(
        groupWhatsappId,
        whatsappId,
        knockoutUpdate(now),
        "beginHpRegen",
      );
    }

    if (!until) return player;

    if (now.getTime() >= until.getTime()) {
      const restored = await this.updateIf(
        groupWhatsappId,
        whatsappId,
        {},
        {
          $set: { hp: DEFAULT_PLAYER_HP },
          $unset: CLEAR_HP_REGEN,
        },
      );
      return (
        restored ?? { ...player, hp: DEFAULT_PLAYER_HP, hpRegenUntil: null }
      );
    }

    const from = player.hpRegenFrom ? new Date(player.hpRegenFrom) : now;
    const startHp =
      typeof player.hpRegenStartHp === "number"
        ? player.hpRegenStartHp
        : player.hp;
    const hp = regeneratedHp(startHp, from, until, now);
    if (hp === player.hp) return player;

    const updated = await this.updateIf(
      groupWhatsappId,
      whatsappId,
      {},
      { $set: { hp } },
    );
    return updated ?? { ...player, hp };
  }
}

/** Default player rekey, used by identity merges. */
export const rekeyPlayerProfile: PlayerRekey = (groupWhatsappId, from, to) =>
  new PlayerService().rekeyProfile(groupWhatsappId, from, to);
