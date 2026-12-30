import { CombatService } from "../../../database/services/CombatService/combat.service";
import { FishingService } from "../../../database/services/FishingService/fishing.service";
import { InventoryService } from "../../../database/services/InventoryService/inventory.service";
import { PlayerService } from "../../../database/services/PlayerService/player.service";

/** The shop sells into every player domain; each handler picks what it uses. */
export type ShopServices = {
  players: PlayerService;
  combat: CombatService;
  inventory: InventoryService;
  fishing: FishingService;
};

export function createShopServices(
  players: PlayerService = new PlayerService(),
): ShopServices {
  return {
    players,
    combat: new CombatService(players),
    inventory: new InventoryService(players),
    fishing: new FishingService(players),
  };
}
