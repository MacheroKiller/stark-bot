import cron, { type ScheduledTask } from "node-cron";
import {
  formatRankRewardMessage,
  MESSAGE_RANK_REWARDS,
  rewardForRank,
  type RankRewardLine,
} from "../player/rank-rewards";
import { sendMessageToGroup } from "../whatsapp/send-message";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { isGroupAllowedInCurrentEnv } from "../../shared/utils/env/env";
import logger from "../../shared/utils/logger/logger";

const RANK_REWARD_CRON = "5 0 * * *";
const TIMEZONE = "America/Bogota";

/** Pays daily message-ranking rewards in groups with the casino enabled. */
export class RankRewardScheduler {
  private task?: ScheduledTask;
  private running = false;
  private startupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly groupService: GroupService = new GroupService(),
    private readonly userService: UserService = new UserService(),
    private readonly walletService: WalletService = new WalletService(),
  ) {}

  start(): void {
    this.task = cron.schedule(
      RANK_REWARD_CRON,
      () => {
        this.runDailyRewards().catch((error) => {
          logger.error("[RankReward] Unhandled scheduler error", { error });
        });
      },
      { timezone: TIMEZONE },
    );

    this.startupTimer = setTimeout(() => {
      this.startupTimer = null;
      this.runDailyRewards().catch((error) => {
        logger.error("[RankReward] Startup payout failed", { error });
      });
    }, 20_000);

    logger.info(
      `[RankReward] Scheduler registered — fires daily at 00:05 (${TIMEZONE})`,
    );
  }

  stop(): void {
    this.task?.stop();
    this.task = undefined;
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.startupTimer = null;
  }

  async runDailyRewards(now: Date = new Date()): Promise<void> {
    if (this.running) {
      logger.warn("[RankReward] A run is already in progress — skipping");
      return;
    }

    this.running = true;
    try {
      const groups = await this.groupService.findApprovedWithCasino();
      for (const group of groups) {
        if (!isGroupAllowedInCurrentEnv(group.whatsappId)) continue;
        if (group.casinoEnabled !== true) continue;
        await this.payGroup(group.whatsappId, now);
      }
    } finally {
      this.running = false;
    }
  }

  private async payGroup(groupJid: string, now: Date): Promise<void> {
    try {
      const claimed = await this.groupService.claimRankRewardDay(groupJid, now);
      if (!claimed) return;

      const ranking = await this.userService.getMessageRanking(
        groupJid,
        MESSAGE_RANK_REWARDS.length,
      );

      const lines: RankRewardLine[] = [];
      for (let index = 0; index < ranking.length; index++) {
        const user = ranking[index]!;
        const position = index + 1;
        const amount = rewardForRank(position);
        if (amount <= 0) continue;

        try {
          await this.walletService.credit(
            groupJid,
            user.whatsappId,
            amount,
          );
          lines.push({
            whatsappId: user.whatsappId,
            position,
            amount,
          });
        } catch (error) {
          logger.error("[RankReward] Credit failed", {
            groupJid,
            whatsappId: user.whatsappId,
            amount,
            error,
          });
        }
      }

      if (lines.length === 0) return;

      await sendMessageToGroup(
        groupJid,
        formatRankRewardMessage(lines),
        lines.map((line) => line.whatsappId),
      );
    } catch (error) {
      logger.error("[RankReward] Group payout failed", { groupJid, error });
    }
  }
}
