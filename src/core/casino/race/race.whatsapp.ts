import { GroupService } from "../../../database/services/GroupService/group.service";
import { Service } from "../../../framework/container";
import type { RaceDelivery } from "../../schedulers/race.scheduler";
import {
  GIF_SENDER,
  WHATSAPP_SOCKET,
  type GifSender,
  type SocketProvider,
} from "../../whatsapp/whatsapp.tokens";
import { RACE_CONFIG } from "./race.config";
import { renderRaceMedia } from "./race.media";
import type { Race } from "./race.types";

@Service(GroupService, WHATSAPP_SOCKET, GIF_SENDER)
export class WhatsAppRaceDelivery implements RaceDelivery {
  constructor(
    private readonly groups: GroupService,
    private readonly getSocket: SocketProvider,
    private readonly sendGif: GifSender,
  ) {}

  async ready(): Promise<boolean> {
    try {
      return this.getSocket().ws.isOpen;
    } catch {
      return false;
    }
  }

  async allowed(group: string): Promise<boolean> {
    const stored = await this.groups.findByWhatsappId(group);
    return (
      stored?.status === "approved" &&
      stored.botEnabled !== false &&
      !stored.isAnnouncementOnly
    );
  }

  async text(
    group: string,
    text: string,
    mentions: string[] = [],
  ): Promise<void> {
    if (!(await this.allowed(group))) return;
    // Durable notifications must observe send failures to retry after reconnects.
    await this.getSocket().sendMessage(group, { text, mentions });
  }

  async animation(race: Race, text: string, mentions: string[]): Promise<void> {
    const video = await renderRaceMedia(race.horses, race.result!);
    if (!(await this.allowed(race.groupWhatsappId))) return;
    if (RACE_CONFIG.media.format === "mp4-gif") {
      await this.sendGif(race.groupWhatsappId, video, text, mentions);
    } else {
      await this.getSocket().sendMessage(race.groupWhatsappId, {
        video,
        mimetype: "video/mp4",
        caption: text,
        mentions,
      });
    }
  }
}
