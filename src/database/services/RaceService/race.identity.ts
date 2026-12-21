import { Service } from "../../../framework/container";
import { getRaceCollection } from "../../models/race.model";
import { getMongoClient } from "../../mongo";
import { CasinoBankService } from "../CasinoBankService/casino-bank.service";
import { rekeyWallet } from "../UserService/user-identity";
import { WalletService } from "../WalletService/wallet.service";

/** The existing sender normalization also moves race stakes. During an active
 * race, moving a wallet and its outstanding stake must be indivisible. */
@Service(WalletService, CasinoBankService)
export class RaceIdentityService {
  constructor(
    private readonly wallets: WalletService,
    private readonly bank: CasinoBankService,
  ) {}

  async rekeyWallet(group: string, from: string, to: string): Promise<void> {
    const races = getRaceCollection();
    const active = await races.findOne(
      { groupWhatsappId: group, active: true },
      { projection: { _id: 1 } },
    );
    if (!active) await rekeyWallet(group, from, to);
    else
      await getMongoClient().withSession((session) =>
        session.withTransaction(
          async () => {
            const race = await races.findOne(
              { groupWhatsappId: group, active: true },
              { session },
            );
            const source = race?.bets.find((bet) => bet.userJid === from);
            if (race && source) {
              const target = race.bets.find((bet) => bet.userJid === to);
              if (
                target &&
                ["CREATED", "BETTING", "LOCKED"].includes(race.state)
              ) {
                // When two formerly unrelated identities turn out to be one player,
                // keep the canonical bet and refund the alias before the result exists.
                await this.wallets.credit(group, from, source.amount, session);
                await this.bank.debitForGame("race", source.amount, session);
                race.bets = race.bets.filter((bet) => bet !== source);
              } else source.userJid = to;
              await races.updateOne(
                { _id: race._id },
                { $set: { bets: race.bets } },
                { session },
              );
            }
            await rekeyWallet(group, from, to, session);
          },
          {
            writeConcern: { w: "majority" },
            readConcern: { level: "snapshot" },
          },
        ),
      );

    // Completed race amounts are immutable; only the display identity changes.
    await races.updateMany(
      { groupWhatsappId: group, active: false, "bets.userJid": from },
      { $set: { "bets.$[bet].userJid": to } },
      { arrayFilters: [{ "bet.userJid": from }] },
    );
  }
}
