import { Service, Token } from "../../../framework/container";
import type { RaceService } from "../../../core/casino/race/race.service";
import {
  getRaceCollection,
  getRaceReceiptCollection,
} from "../../models/race.model";
import { getGroupCollection } from "../../models/group.model";
import { getFishingProfileCollection } from "../../models/fishing-profile.model";
import { getMessageLogCollection } from "../../models/messageLog.model";
import { getPlayerProfileCollection } from "../../models/player-profile.model";
import { getUserCollection } from "../../models/user.model";
import { getWalletCollection } from "../../models/wallet.model";
import { getWeeklySummaryReportCollection } from "../../models/weeklySummaryReport.model";
import { GroupSummaryConfigService } from "../GroupSummaryConfigService/groupSummaryConfig.service";

export interface GroupPurgeResult {
  group: number;
  users: number;
  playerProfiles: number;
  fishingProfiles: number;
  wallets: number;
  messageLogs: number;
  summaryReports: number;
}

/**
 * Deletes everything stored for a group: the group record, its users,
 * player and fishing profiles, wallets, weekly-summary config, logged messages and reports. Used when the
 * bot is removed from the group, so adding it back starts from scratch
 * (pending approval, empty economy). The casino bank is shared by every
 * group and is not touched.
 */
type Deletable = {
  deleteMany(filter: object): Promise<{ deletedCount: number }>;
  deleteOne(filter: object): Promise<{ deletedCount: number }>;
};

export interface GroupCleanupCollections {
  groups: () => Deletable;
  users: () => Deletable;
  playerProfiles: () => Deletable;
  fishingProfiles: () => Deletable;
  wallets: () => Deletable;
  messageLogs: () => Deletable;
  summaryReports: () => Deletable;
  purgeRaces?: (group: string) => Promise<void>;
}

export const GROUP_CLEANUP_COLLECTIONS = new Token<GroupCleanupCollections>(
  "Group cleanup collections",
);

export function createGroupCleanupCollections(
  raceService: Pick<RaceService, "closeGroup">,
): GroupCleanupCollections {
  return {
    groups: getGroupCollection,
    users: getUserCollection,
    playerProfiles: getPlayerProfileCollection,
    fishingProfiles: getFishingProfileCollection,
    wallets: getWalletCollection,
    messageLogs: getMessageLogCollection,
    summaryReports: getWeeklySummaryReportCollection,
    async purgeRaces(group) {
      // Fence new race operations before refunding active stakes or erasing history.
      await getGroupCollection().updateOne(
        { whatsappId: group },
        { $set: { casinoEnabled: false } },
      );
      await raceService.closeGroup(group);
      await getRaceCollection().deleteMany({ groupWhatsappId: group });
      await getRaceReceiptCollection().deleteMany({ groupWhatsappId: group });
    },
  };
}

@Service(GroupSummaryConfigService, GROUP_CLEANUP_COLLECTIONS)
export class GroupCleanupService {
  constructor(
    private readonly summaryConfigService: Pick<
      GroupSummaryConfigService,
      "remove"
    >,
    private readonly collections: GroupCleanupCollections,
  ) {}

  async purgeGroup(groupWhatsappId: string): Promise<GroupPurgeResult> {
    const byGroup = { groupWhatsappId };
    const c = this.collections;
    await c.purgeRaces?.(groupWhatsappId);

    const [
      users,
      playerProfiles,
      fishingProfiles,
      wallets,
      messageLogs,
      summaryReports,
    ] = await Promise.all([
      c.users().deleteMany(byGroup),
      c.playerProfiles().deleteMany(byGroup),
      c.fishingProfiles().deleteMany(byGroup),
      c.wallets().deleteMany(byGroup),
      c.messageLogs().deleteMany(byGroup),
      c.summaryReports().deleteMany(byGroup),
      this.summaryConfigService.remove(groupWhatsappId),
    ]);
    // Last, so a failure above leaves the group visible in /groups.
    const group = await c.groups().deleteOne({ whatsappId: groupWhatsappId });

    return {
      group: group.deletedCount,
      users: users.deletedCount,
      playerProfiles: playerProfiles.deletedCount,
      fishingProfiles: fishingProfiles.deletedCount,
      wallets: wallets.deletedCount,
      messageLogs: messageLogs.deletedCount,
      summaryReports: summaryReports.deletedCount,
    };
  }
}
