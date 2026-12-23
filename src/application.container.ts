import { Container } from "./framework/container";
import {
  RACE_CLOCK,
  RACE_HORSE_GENERATOR,
  RaceService,
} from "./core/casino/race/race.service";
import { RACE_STORE } from "./core/casino/race/race.store";
import { generateRaceHorses } from "./core/casino/race/race.odds";
import { MongoRaceStore } from "./database/services/RaceService/race.store";
import {
  createGroupCleanupCollections,
  GROUP_CLEANUP_COLLECTIONS,
} from "./database/services/GroupCleanupService/group-cleanup.service";
import { RACE_DELIVERY } from "./core/schedulers/race.scheduler";
import { WhatsAppRaceDelivery } from "./core/casino/race/race.whatsapp";

/** The container owns production services; socket bindings are provided at the WhatsApp edge. */
export function createApplicationContainer(
  raceClock: () => Date = () => new Date(),
): Container {
  return new Container()
    .value(RACE_CLOCK, raceClock)
    .value(RACE_HORSE_GENERATOR, generateRaceHorses)
    .factory(RACE_STORE, (container) => container.resolve(MongoRaceStore))
    .factory(RACE_DELIVERY, (container) =>
      container.resolve(WhatsAppRaceDelivery),
    )
    .factory(GROUP_CLEANUP_COLLECTIONS, (container) =>
      createGroupCleanupCollections(container.resolve(RaceService)),
    );
}

export const applicationContainer = createApplicationContainer();
