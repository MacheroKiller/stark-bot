import { Service } from "../../../framework/container";
import type {
  PlayerProfile,
  PotionStack,
} from "../../interfaces/player-profile.interface";
import {
  addToStacks,
  removeFromStacks,
} from "../PlayerService/inventory-stacks";
import { PlayerService } from "../PlayerService/player.service";

type ConsumableBag = "potions" | "drugs";

/** Consumables (potions, drugs) and one-off luxuries a player owns. */
@Service(PlayerService)
export class InventoryService {
  constructor(private readonly players: PlayerService = new PlayerService()) {}

  /** Adds `qty` of a potion id to the player's potion bag. */
  async addPotion(
    groupWhatsappId: string,
    whatsappId: string,
    potionId: string,
    qty = 1,
  ): Promise<PlayerProfile> {
    return this.addConsumable(
      "potions",
      groupWhatsappId,
      whatsappId,
      potionId,
      qty,
    );
  }

  /**
   * Consumes 1 potion by id.
   * @returns Updated profile, or `null` if the player does not have it.
   */
  async consumePotion(
    groupWhatsappId: string,
    whatsappId: string,
    potionId: string,
  ): Promise<PlayerProfile | null> {
    return this.consume("potions", groupWhatsappId, whatsappId, potionId);
  }

  /** Adds `qty` of a drug id to the player's drug bag. */
  async addDrug(
    groupWhatsappId: string,
    whatsappId: string,
    drugId: string,
    qty = 1,
  ): Promise<PlayerProfile> {
    return this.addConsumable(
      "drugs",
      groupWhatsappId,
      whatsappId,
      drugId,
      qty,
    );
  }

  /**
   * Consumes 1 drug by id.
   * @returns Updated profile, or `null` if the player does not have it.
   */
  async consumeDrug(
    groupWhatsappId: string,
    whatsappId: string,
    drugId: string,
  ): Promise<PlayerProfile | null> {
    return this.consume("drugs", groupWhatsappId, whatsappId, drugId);
  }

  /**
   * Unlocks a luxury id once.
   * @returns Updated profile, or `null` if that id is already owned.
   */
  async addLuxury(
    groupWhatsappId: string,
    whatsappId: string,
    luxuryId: string,
  ): Promise<PlayerProfile | null> {
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    if ((player.ownedLuxuryIds ?? []).includes(luxuryId)) return null;

    return this.players.updateIf(
      groupWhatsappId,
      whatsappId,
      { ownedLuxuryIds: { $ne: luxuryId } },
      { $addToSet: { ownedLuxuryIds: luxuryId } },
    );
  }

  /**
   * Removes a luxury id the player owns.
   * @returns Updated profile, or `null` if they do not have it.
   */
  async removeLuxury(
    groupWhatsappId: string,
    whatsappId: string,
    luxuryId: string,
  ): Promise<PlayerProfile | null> {
    await this.players.findOrCreatePlayer(groupWhatsappId, whatsappId);

    return this.players.updateIf(
      groupWhatsappId,
      whatsappId,
      { ownedLuxuryIds: luxuryId },
      { $pull: { ownedLuxuryIds: luxuryId } },
    );
  }

  private async addConsumable(
    bag: ConsumableBag,
    groupWhatsappId: string,
    whatsappId: string,
    itemId: string,
    qty: number,
  ): Promise<PlayerProfile> {
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      throw new Error(`Invalid ${bag} qty: ${qty}`);
    }

    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const stacks = addToStacks(bagOf(player, bag), itemId, qty);

    return this.players.update(
      groupWhatsappId,
      whatsappId,
      { $set: { [`inventory.${bag}`]: stacks } },
      `add to ${bag}`,
    );
  }

  private async consume(
    bag: ConsumableBag,
    groupWhatsappId: string,
    whatsappId: string,
    itemId: string,
  ): Promise<PlayerProfile | null> {
    const player = await this.players.findOrCreatePlayer(
      groupWhatsappId,
      whatsappId,
    );
    const next = removeFromStacks(bagOf(player, bag), itemId, 1);
    if (!next) return null;

    return this.players.update(
      groupWhatsappId,
      whatsappId,
      { $set: { [`inventory.${bag}`]: next } },
      `consume from ${bag}`,
    );
  }
}

function bagOf(player: PlayerProfile, bag: ConsumableBag): PotionStack[] {
  return player.inventory[bag] ?? [];
}
