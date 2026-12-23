import { randomUUID } from "node:crypto";
import { isGroupAllowedInCurrentEnv } from "../../shared/utils/env/env";
import {
  Semaphore,
  SemaphoreFullError,
} from "../../shared/utils/concurrency/semaphore";
import logger from "../../shared/utils/logger/logger";
import { RACE_CONFIG } from "../casino/race/race.config";
import { formatRaceClosing, formatRaceResult } from "../casino/race/race";
import { RaceService, RACE_CLOCK } from "../casino/race/race.service";
import { Service, Token } from "../../framework/container";
import type { Race, RaceState } from "../casino/race/race.types";

export interface RaceDelivery {
  allowed(group: string): Promise<boolean>;
  ready?(): Promise<boolean>;
  text(group: string, text: string, mentions?: string[]): Promise<void>;
  animation(race: Race, text: string, mentions: string[]): Promise<void>;
}

export const RACE_DELIVERY = new Token<RaceDelivery>("Race delivery");

@Service(RaceService, RACE_DELIVERY, RACE_CLOCK)
export class RaceScheduler {
  private timer?: ReturnType<typeof setInterval>;
  private readonly inFlight = new Set<string>();
  private polling = false;
  private readonly processing = new Semaphore(RACE_CONFIG.maxConcurrentJobs);
  private readonly notifications = new Semaphore(
    RACE_CONFIG.media.maxConcurrent,
    0,
  );

  constructor(
    private readonly service: RaceService,
    private readonly delivery: RaceDelivery,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  start(): void {
    if (this.timer) return;
    const poll = () => {
      void this.tick().catch(() => logger.error("[Race] Poll failed"));
    };
    this.timer = setInterval(poll, RACE_CONFIG.pollMs);
    poll();
  }
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async tick(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    let tasks: Promise<void>[];
    try {
      const due = await this.service.store.due(this.clock());
      tasks = due
        .filter(
          (race) =>
            isGroupAllowedInCurrentEnv(race.groupWhatsappId) &&
            !this.inFlight.has(race._id),
        )
        .map(async (race) => {
          this.inFlight.add(race._id);
          try {
            await this.process(race);
          } catch {
            logger.error("[Race] Processing failed; will retry");
          } finally {
            this.inFlight.delete(race._id);
          }
        });
    } finally {
      this.polling = false;
    }
    await Promise.all(tasks!);
  }

  private async process(initial: Race): Promise<void> {
    const group = initial.groupWhatsappId;
    let race: Race | null = initial;
    while (race?.active) {
      const previous: RaceState = race.state;
      const id: string = race._id;
      race = await this.processing.run<Race | null>(() =>
        this.service.advance(id, previous),
      );
      if (!race || race.state === previous) return;
      if (previous === "BETTING" && race.state === "LOCKED") {
        // Closing is best effort. Wallet settlement does not depend on WhatsApp.
        const text = formatRaceClosing(race);
        void this.delivery
          .allowed(group)
          .then((allowed) =>
            allowed ? this.delivery.text(group, text) : undefined,
          )
          .catch(() => {});
      }
    }
    if (!race?.notification || race.notification.sent) return;
    try {
      await this.notifications.run(() => this.notify(race!));
    } catch (error) {
      if (!(error instanceof SemaphoreFullError)) throw error;
    }
  }

  private async notify(race: Race): Promise<void> {
    const group = race.groupWhatsappId;
    if (this.delivery.ready && !(await this.delivery.ready())) return;
    const token = randomUUID();
    const claimed = await this.service.store.claimNotification(
      race._id,
      this.clock(),
      token,
    );
    if (!claimed) return;
    let sent = false;
    try {
      if (!(await this.delivery.allowed(group))) {
        sent = true;
        return;
      }
      const { text, mentions } = formatRaceResult(claimed);
      if (claimed.state === "COMPLETED") {
        try {
          await this.delivery.animation(claimed, text, mentions);
          sent = true;
          return;
        } catch {
          logger.warn("[Race] Animation failed; sending text");
        }
      }
      await this.delivery.text(group, text, mentions);
      sent = true;
    } finally {
      await this.service.store.finishNotification(
        claimed._id,
        token,
        sent,
        this.clock(),
      );
    }
  }
}
