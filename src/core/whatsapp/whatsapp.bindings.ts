import type { Container } from "../../framework/container";
import { whatsappClient } from "./client";
import { sendGifToGroup, sendMessageToGroup } from "./send-message";
import { GIF_SENDER, TEXT_SENDER, WHATSAPP_SOCKET } from "./whatsapp.tokens";

/** Register transport functions without acquiring a socket during startup. */
export function bindWhatsApp(container: Container): void {
  container
    .value(TEXT_SENDER, (group, text, mentions) =>
      sendMessageToGroup(group, text, mentions),
    )
    .value(WHATSAPP_SOCKET, () => whatsappClient.getSocket())
    .value(GIF_SENDER, (group, video, caption, mentions) =>
      sendGifToGroup(group, video, caption, mentions),
    );
}
