import { getInteractiveResponse, type proto } from "baileys";
import { blackjackMachine } from "../../core/casino/blackjack";
import {
  reactToMessage,
  sendMessageToGroup,
} from "../../core/whatsapp/send-message";
import { parseBjButtonId } from "./bj.buttons.parse";

export { parseBjButtonId } from "./bj.buttons.parse";
import { GroupService } from "../../database/services/GroupService/group.service";
import { removeLidSuffix } from "../../shared/utils/jid/jid";

export function blackjackButtonIdFromMessage(
  msg: proto.IWebMessageInfo,
): string | undefined {
  const response = getInteractiveResponse(msg);
  if (!response) return undefined;
  if (response.type === "native_flow") return response.id;
  if (response.type === "list") return response.id;
  return response.id;
}

export async function handleBlackjackButtonPress(
  groupJid: string,
  userJid: string,
  msg: proto.IWebMessageInfo,
  groupService: GroupService = new GroupService(),
): Promise<boolean> {
  const action = parseBjButtonId(blackjackButtonIdFromMessage(msg));
  if (!action) return false;

  const reject = async (reason: string): Promise<void> => {
    if (msg.key?.id) {
      await reactToMessage(groupJid, msg.key, "❌");
    }
    await sendMessageToGroup(
      groupJid,
      `❌ @${removeLidSuffix(userJid)} blackjack rechazado: ${reason}`,
      [userJid],
    );
  };

  const group = await groupService.findByWhatsappId(groupJid);
  if (!groupService.isCasinoEnabled(group)) {
    await reject(
      "el casino no está activo. Pide al owner que use /casino enable.",
    );
    return true;
  }

  if (!blackjackMachine.isRunning(groupJid)) {
    await reject("la mesa de blackjack no está abierta.");
    return true;
  }

  const result =
    action === "hit"
      ? blackjackMachine.hit(groupJid, userJid)
      : blackjackMachine.stand(groupJid, userJid);

  if (!result.ok) {
    await reject(result.reason);
    return true;
  }

  if (msg.key?.id) {
    await reactToMessage(groupJid, msg.key, "✅");
  }
  return true;
}
