import { Service } from "../../../framework/container";
import { RaceService } from "../../../core/casino/race/race.service";
import { getRaceCollection } from "../../models/race.model";
import { rekeyWallet } from "../UserService/user-identity";

/** Active race stakes and wallet moves share the recoverable race journal. */
@Service(RaceService)
export class RaceIdentityService {
  constructor(private readonly raceService: RaceService) {}

  async rekeyWallet(group: string, from: string, to: string): Promise<void> {
    if (!(await this.raceService.rekey(group, from, to)))
      await rekeyWallet(group, from, to);
    await getRaceCollection().updateMany(
      { groupWhatsappId: group, active: false, "bets.userJid": from },
      { $set: { "bets.$[bet].userJid": to } },
      { arrayFilters: [{ "bet.userJid": from }] },
    );
  }
}
