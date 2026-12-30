import { handlers } from "./commands/command.registry";
import { pruneRaceMedia } from "./core/casino/race/race.media";
import { applicationContainer } from "./application.container";
import { RaceScheduler } from "./core/schedulers/race.scheduler";
import { RankRewardScheduler } from "./core/schedulers/rank-reward.scheduler";
import { WeeklySummaryScheduler } from "./core/schedulers/weekly-summary.scheduler";
import { createLlmFromEnv } from "./core/summary/llm/create-llm.provider";
import { SummaryService } from "./core/summary/summary.service";
import { startQrServer } from "./core/http/qr.server";
import { whatsappClient } from "./core/whatsapp/client";
import { initDatabase } from "./database/database.bootstrap";
import { GlobalCommandConfigService } from "./database/services/GlobalCommandConfigService/globalCommandConfig.service";
import { GroupSummaryConfigService } from "./database/services/GroupSummaryConfigService/groupSummaryConfig.service";
import type { ILogger } from "./shared/utils/logger/logger";
import logger, { createLogger } from "./shared/utils/logger/logger";

export class Application {
  private readonly logger: ILogger;

  constructor() {
    this.logger = createLogger();
  }

  async initialize(): Promise<void> {
    this.logger.info("🚀 Initializing Stark Bot...");

    await initDatabase(this.logger);
    await this.seedCommandConfig();
    // Must finish BEFORE WhatsApp starts delivering messages: the
    // messages.upsert handler checks this in-memory cache to decide which
    // groups get their text logged.
    await applicationContainer.resolve(GroupSummaryConfigService).loadCache();
    // Before WhatsApp, so the first QR can already be scanned from the page.
    startQrServer();
    await this.initializeWhatsApp();
    this.startWeeklySummaryScheduler();
    new RankRewardScheduler().start();
    applicationContainer.resolve(RaceScheduler).start();
    void pruneRaceMedia().catch(() =>
      this.logger.warn("[Race] Temporary file cleanup failed"),
    );

    this.logger.info("Stark Bot initialized successfully");
  }

  // ---------------------------------------------------------------------------
  // Command config
  // ---------------------------------------------------------------------------

  private async seedCommandConfig(): Promise<void> {
    this.logger.info("Seeding global command config...");
    const globalCommandConfigService = applicationContainer.resolve(
      GlobalCommandConfigService,
    );
    await globalCommandConfigService.seedDefaults(
      handlers.map((h) => h.command),
    );
    this.logger.info(
      `Global command config ready (${handlers.length} commands).`,
    );
  }

  // ---------------------------------------------------------------------------
  // Weekly summary (any LLM via AI_* env)
  // ---------------------------------------------------------------------------

  /**
   * Not a command, so /globaldisable can't pause it. Global killswitch:
   * WEEKLY_SUMMARY_ENABLED=false in .env. Also stays off (without crashing
   * the bot) when AI_API_KEY / GEMINI_API_KEY is missing.
   */
  private startWeeklySummaryScheduler(): void {
    if (process.env.WEEKLY_SUMMARY_ENABLED === "false") {
      this.logger.warn(
        "Weekly summary disabled (WEEKLY_SUMMARY_ENABLED=false) — scheduler not started",
      );
      return;
    }

    const llm = createLlmFromEnv();
    if (!llm.ok) {
      this.logger.warn(`${llm.reason} — weekly summary scheduler not started`);
      return;
    }

    this.logger.info(
      `Weekly summary LLM: ${llm.provider.providerName} / ${llm.provider.modelName}`,
    );

    new WeeklySummaryScheduler(
      new SummaryService({ provider: llm.provider }),
    ).start();
  }

  // ---------------------------------------------------------------------------
  // WhatsApp
  // ---------------------------------------------------------------------------

  private async initializeWhatsApp(): Promise<void> {
    this.logger.info("Initializing WhatsApp client...");
    await whatsappClient.init();
  }
}

// ----------------------------------------------------------------------------
// BOOTSTRAP FUNCTION
// ----------------------------------------------------------------------------

export async function bootstrap(): Promise<void> {
  logger.info("Initializing WhatsApp client...");
  const app = new Application();
  await app.initialize();
}
