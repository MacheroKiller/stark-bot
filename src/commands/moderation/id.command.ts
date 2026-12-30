import type { proto } from "baileys";
import { formatUserInfo, resolveIdTarget } from "../../core/users/user-info";
import { GroupService } from "../../database/services/GroupService/group.service";
import { PlayerService } from "../../database/services/PlayerService/player.service";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import {
  defaultPnForLid,
  resolveUserIdentities,
  type PnForLid,
} from "../../core/users/user-identities";
import logger from "../../shared/utils/logger/logger";
import { isOwner } from "../../shared/utils/owner/owner";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

export interface IdCommandDeps {
  groupService: Pick<
    GroupService,
    "findByWhatsappId" | "isMuted" | "isMimicked"
  >;
  userService: Pick<UserService, "findUser" | "findUserPositionList">;
  walletService: Pick<WalletService, "findWallet">;
  playerService: Pick<PlayerService, "findPlayer">;
  isOwner: (jid: string) => boolean;
  send: (jid: string, text: string) => Promise<unknown>;
  /** LID → phone JID, when WhatsApp has shared the mapping. */
  pnForLid: PnForLid;
}

// Lazy: send-message reaches the WhatsApp client, which imports the registry.
async function defaultSend(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } =
    await import("../../core/whatsapp/send-message");
  return sendMessageToGroup(jid, text);
}

/**
 * `/id @user` (admins + owner): the user's JID, role, messages, ranking,
 * balance… sent to the requester's private chat, not to the group.
 */
export class IdCommand implements CommandHandler {
  command = Commands.ID;
  description = "Admin/owner: /id @user manda sus datos a tu privado";
  requiresAdmin = true;
  locked = true;

  private readonly deps: IdCommandDeps;

  constructor(deps: Partial<IdCommandDeps> = {}) {
    this.deps = {
      groupService: new GroupService(),
      userService: new UserService(),
      walletService: new WalletService(),
      playerService: new PlayerService(),
      isOwner,
      send: defaultSend,
      pnForLid: defaultPnForLid,
      ...deps,
    };
  }

  async execute(
    _message: string,
    groupJid: string,
    userSender: string,
    msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupJid, "Uso: `/id @user`", this.deps.send))) {
      return;
    }

    const target = await resolveUserIdentities(
      resolveIdTarget(msgObj, userSender),
      this.deps.pnForLid,
    );
    // Not rekeyed yet: the record may still be under the LID.
    const targetJid =
      target.lid &&
      !(await this.deps.userService.findUser(groupJid, target.jid)) &&
      (await this.deps.userService.findUser(groupJid, target.lid))
        ? target.lid
        : target.jid;
    const group = await this.deps.groupService.findByWhatsappId(groupJid);
    const user = await this.deps.userService.findUser(groupJid, targetJid);
    const positions = user
      ? await this.deps.userService.findUserPositionList(groupJid, [targetJid])
      : undefined;
    const wallet = await this.deps.walletService.findWallet(
      groupJid,
      targetJid,
    );

    const player = await this.deps.playerService.findPlayer(
      groupJid,
      targetJid,
    );

    const text = formatUserInfo({
      jid: target.jid,
      lid: target.lid,
      groupName: group?.name ?? groupJid,
      isOwner:
        this.deps.isOwner(target.jid) ||
        Boolean(target.lid && this.deps.isOwner(target.lid)),
      user,
      position: positions?.get(targetJid),
      balance: wallet?.balance,
      hp: player?.hp,
      muted: target.all.some((jid) =>
        this.deps.groupService.isMuted(group, jid),
      ),
      mimicked: target.all.some((jid) =>
        this.deps.groupService.isMimicked(group, jid),
      ),
    });

    try {
      await this.deps.send(userSender, text);
      await this.deps.send(groupJid, "📩 Te mandé la info por privado.");
    } catch (error) {
      logger.error("/id: private message failed", { error });
      await this.deps.send(
        groupJid,
        "⚠️ No pude mandarte el privado. Escribile primero al bot y probá de nuevo.",
      );
    }
  }
}
