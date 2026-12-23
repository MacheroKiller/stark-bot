import type { proto } from "baileys";
import { formatUserInfo, resolveIdTarget } from "../../core/users/user-info";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { canonicalUserJid } from "../../shared/utils/jid/identity-map";
import logger from "../../shared/utils/logger/logger";
import { isOwner } from "../../shared/utils/owner/owner";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

export interface IdCommandDeps {
  groupService: Pick<GroupService, "findByWhatsappId" | "isMuted" | "isMimicked">;
  userService: Pick<UserService, "findUser" | "findUserPositionList">;
  walletService: Pick<WalletService, "findWallet">;
  isOwner: (jid: string) => boolean;
  send: (jid: string, text: string) => Promise<unknown>;
}

// Lazy: send-message reaches the WhatsApp client, which imports the registry.
async function defaultSend(jid: string, text: string): Promise<unknown> {
  const { sendMessageToGroup } = await import("../../core/whatsapp/send-message");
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
      isOwner,
      send: defaultSend,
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

    const targetJid = canonicalUserJid(resolveIdTarget(msgObj, userSender));
    const group = await this.deps.groupService.findByWhatsappId(groupJid);
    const user = await this.deps.userService.findUser(groupJid, targetJid);
    const positions = user
      ? await this.deps.userService.findUserPositionList(groupJid, [targetJid])
      : undefined;
    const wallet = await this.deps.walletService.findWallet(groupJid, targetJid);

    const text = formatUserInfo({
      jid: targetJid,
      groupName: group?.name ?? groupJid,
      isOwner: this.deps.isOwner(targetJid),
      user,
      position: positions?.get(targetJid),
      balance: wallet?.balance,
      muted: this.deps.groupService.isMuted(group, targetJid),
      mimicked: this.deps.groupService.isMimicked(group, targetJid),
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
