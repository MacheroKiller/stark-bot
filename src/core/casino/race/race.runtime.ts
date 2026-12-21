import { MongoRaceStore } from "../../../database/services/RaceService/race.store";
import { generateRaceHorses } from "./race.odds";
import { RaceService } from "./race.service";

export const raceService = new RaceService(
  new MongoRaceStore(),
  undefined,
  generateRaceHorses,
);
