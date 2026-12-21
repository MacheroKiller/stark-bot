import { GroupService } from "../../../database/services/GroupService/group.service";
import type { RaceDelivery } from "../../schedulers/race.scheduler";
import { RACE_CONFIG } from "./race.config";
import { renderRaceMedia } from "./race.media";

const groups = new GroupService();

export const raceDelivery: RaceDelivery = {
  async ready() {
    const { whatsappClient } = await import("../../whatsapp/client");
    try {
      return whatsappClient.getSocket().ws.isOpen;
    } catch {
      return false;
    }
  },
  async allowed(group) {
    const stored = await groups.findByWhatsappId(group);
    return (
      stored?.status === "approved" &&
      stored.botEnabled !== false &&
      !stored.isAnnouncementOnly
    );
  },
  async text(group, text, mentions = []) {
    if (!(await raceDelivery.allowed(group))) return;
    const { whatsappClient } = await import("../../whatsapp/client");
    // The standard text helper swallows send errors. Durable notifications must
    // observe failures to retry after reconnects.
    await whatsappClient.getSocket().sendMessage(group, { text, mentions });
  },
  async animation(race, text, mentions) {
    const video = await renderRaceMedia(race.horses, race.result!);
    if (!(await raceDelivery.allowed(race.groupWhatsappId))) return;
    if (RACE_CONFIG.media.format === "mp4-gif") {
      const { sendGifToGroup } = await import("../../whatsapp/send-message");
      await sendGifToGroup(race.groupWhatsappId, video, text, mentions);
    } else {
      const { whatsappClient } = await import("../../whatsapp/client");
      await whatsappClient.getSocket().sendMessage(race.groupWhatsappId, {
        video,
        mimetype: "video/mp4",
        caption: text,
        mentions,
      });
    }
  },
};
