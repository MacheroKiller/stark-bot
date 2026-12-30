import type { proto } from "baileys";
import { drugBuffs } from "../../core/player/drug-buffs";
import { DRUGS } from "../../core/player/drugs.catalog";
import { formatPlayerProfile } from "../../core/player/player-profile.format";
import {
  TEXT_SENDER,
  type TextSender,
} from "../../core/whatsapp/whatsapp.tokens";
import { FishingService } from "../../database/services/FishingService/fishing.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { BaseCommand, Command } from "../../framework/command";
import { Commands } from "../commands.enum";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "*Jugador*",
  "",
  "`/player` — tu información de jugador",
  "`/player @user` — la de otro jugador",
  "",
  "Más ayuda: `/help player`",
].join("\n");

/**
 * `/player [@user]`: HP and combat status, weapon, bag, luxuries, balance,
 * fishing and messages in one short message. Reads only: it creates no
 * profile for someone who never played.
 */
@Command(
  {
    command: Commands.PLAYER,
    description: "Tu información de jugador: /player o /player @user",
  },
  PlayerService,
  FishingService,
  WalletService,
  UserService,
  GroupService,
  TEXT_SENDER,
)
export class PlayerCommand extends BaseCommand {
  constructor(
    private readonly players: Pick<PlayerService, "findPlayer">,
    private readonly fishing: Pick<FishingService, "findProfile">,
    private readonly wallets: Pick<WalletService, "findWallet">,
    private readonly users: Pick<
      UserService,
      "findUser" | "findUserPositionList"
    >,
    private readonly groups: Pick<
      GroupService,
      "findByWhatsappId" | "isCasinoEnabled"
    >,
    private readonly send: TextSender,
  ) {
    super();
  }

  override async execute(
    message: string,
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupJid, USAGE, this.send))) return;

    const args = message.trim().split(/\s+/).slice(1);
    const mentionedJid =
      msgObj?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const targetJid =
      args.length === 0
        ? userSender
        : args.length === 1 && args[0]!.startsWith("@") && mentionedJid
          ? mentionedJid
          : null;
    if (!targetJid) {
      await this.send(groupJid, USAGE);
      return;
    }

    const [player, fishing, wallet, user, group] = await Promise.all([
      this.players.findPlayer(groupJid, targetJid),
      this.fishing.findProfile(groupJid, targetJid),
      this.wallets.findWallet(groupJid, targetJid),
      this.users.findUser(groupJid, targetJid),
      this.groups.findByWhatsappId(groupJid),
    ]);
    const positions = user
      ? await this.users.findUserPositionList(groupJid, [targetJid])
      : undefined;
    const casinoEnabled = this.groups.isCasinoEnabled(group);

    const text = formatPlayerProfile({
      jid: targetJid,
      player,
      fishing,
      balance: wallet?.balance ?? 0,
      messages: user?.totalMessagesSent,
      position: positions?.get(targetJid),
      activeDrugs: casinoEnabled
        ? DRUGS.map((drug) => ({
            name: drug.name,
            remainingMs: drugBuffs.remainingMs(
              groupJid,
              targetJid,
              drug.effect,
            ),
          })).filter((drug) => drug.remainingMs > 0)
        : [],
      casinoEnabled,
    });
    await this.send(groupJid, text, [targetJid]);
  }
}
