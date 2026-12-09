import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import { Commands } from "../commands.enum";
import type { CommandHandler } from "../command.interface";

export class PingCommand implements CommandHandler {
  command = Commands.PING;
  description = "Verified bot";

  async execute(_: string, groupJid: string): Promise<void> {
    const pingMessage = `Pong!`;
    await sendMessageToGroup(groupJid, pingMessage.trim());
  }
}
