import { MongoRaceStore } from "../../../database/services/RaceService/race.store";
import { RaceService } from "./race.service";

export const raceService = new RaceService(new MongoRaceStore());
