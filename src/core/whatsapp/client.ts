import makeWASocket, {
  Browsers,
  DEFAULT_CONNECTION_CONFIG,
  delay,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  useMultiFileAuthState,
  type WASocket,
} from "baileys";
import { applicationContainer } from "../../application.container";
import { RaceIdentityService } from "../../database/services/RaceService/race.identity";
import logger from "../../shared/utils/logger/logger";
import * as path from "path";
import { mkdir } from "fs/promises";
import pino from "pino";
import { bindCallManager, unbindCallManager } from "./call-manager";
import { registerConnectionEvents } from "./handlers/connection.handler";
import { MessageUpsertEvents } from "./handlers/upsert.handler";
import { defaultAdminSyncDeps, syncGroupAdmins } from "./admin-sync";
import { syncStoredGroupNames } from "./group-name-sync";

/**
 * Manages WhatsApp client session using Baileys and multi-file auth state.
 * Handles socket creation, reconnection, and event setup.
 */
export class WhatsAppClient {
  private sock!: WASocket;
  private readonly authFolder: string;
  private reconnectAttempts = 0;
  private reconnecting = false;

  constructor() {
    const sessionId = process.env.WHATSAPP_SESSION_ID || "stark-session";
    this.authFolder = path.join("auth", sessionId);

    this.createAuthFolder().catch((err) => {
      logger.error("❌ Error creating auth folder: " + err);
    });
  }

  async createAuthFolder(): Promise<void> {
    await mkdir(this.authFolder, { recursive: true }).catch(() => {});
  }

  async init(): Promise<void> {
    logger.info("Starting WhatsApp client...");
    await this.createSocket();
  }

  async cleanSocket(): Promise<void> {
    const old = this.sock;
    if (!old) return;

    await unbindCallManager();

    // Remove listeners first so closing it doesn't trigger another reconnect.
    for (const event of [
      "creds.update",
      "connection.update",
      "messages.upsert",
      "groups.upsert",
      "group-participants.update",
    ] as const) {
      old.ev.removeAllListeners(event);
    }

    try {
      old.end(undefined); // actually close the old connection
    } catch {
      /* already closed */
    }

    this.sock = null as any;
    logger.info("WhatsApp client socket cleaned.");
  }

  private async resolveVersion(): Promise<[number, number, number]> {
    // 1) Manual override (env), useful while Baileys catches up.
    const override = process.env.WA_VERSION_OVERRIDE; // e.g. "2,3000,1056633114"
    if (override) {
      const parsed = override.split(",").map(Number);
      if (parsed.length === 3 && parsed.every(Number.isFinite)) {
        logger.info(`Using WA version override: ${parsed.join(".")}`);
        return parsed as [number, number, number];
      }
    }

    // 2) Live lookup against WhatsApp Web itself.
    try {
      const live = await fetchLatestWaWebVersion({});
      if (live?.version) {
        logger.info(`WA version (live): ${live.version.join(".")}`);
        return live.version as [number, number, number];
      }
      logger.warn("Live WA version lookup returned no version", {
        error: live?.error,
      });
    } catch (error) {
      logger.warn("Live WA version lookup failed", { error });
    }

    // 3) Last resort: the constant bundled in Baileys' repo (can be stale).
    const { version } = await fetchLatestBaileysVersion();
    logger.warn(`Falling back to bundled WA version: ${version.join(".")}`);
    return version;
  }

  private async createSocket(): Promise<void> {
    await this.cleanSocket(); // a single call

    const { state, saveCreds } = await useMultiFileAuthState(this.authFolder);
    const version = await this.resolveVersion();

    this.sock = makeWASocket({
      version,
      waWebSocketUrl: DEFAULT_CONNECTION_CONFIG.waWebSocketUrl,
      auth: state,
      browser: Browsers.macOS("Desktop"),
      syncFullHistory: false,
      logger: pino({ level: "warn" }),
    });

    this.sock.ev.on("creds.update", saveCreds);
    bindCallManager(this.sock);
    const sock = this.sock;
    this.sock.ev.on("connection.update", (u) => {
      if (u.connection !== "open") return;
      this.reconnectAttempts = 0;
      // Fire-and-forget: never block or break the connection on a sync error.
      // One fetch feeds both the admin and the group-name sync.
      let fetched:
        ReturnType<typeof sock.groupFetchAllParticipating> | undefined;
      const fetchGroups = () => (fetched ??= sock.groupFetchAllParticipating());
      syncStoredGroupNames(fetchGroups)
        .then((renamed) => {
          if (renamed > 0)
            logger.info(`Nombres de grupos actualizados: ${renamed}`);
        })
        .catch((error) =>
          logger.error("Error sincronizando nombres de grupos", { error }),
        );
      const raceIdentity = applicationContainer.resolve(RaceIdentityService);
      syncGroupAdmins(
        defaultAdminSyncDeps(fetchGroups, (group, from, to) =>
          raceIdentity.rekeyWallet(group, from, to),
        ),
      )
        .then(({ synced, failed }) =>
          logger.info(
            `Admins sincronizados al conectar: ${synced} grupos (${failed} con error)`,
          ),
        )
        .catch((error) =>
          logger.error("Error sincronizando admins al conectar", { error }),
        );
    });
    registerConnectionEvents(this.sock, () => this.reconnect());
    MessageUpsertEvents(this.sock);
  }

  async reconnect(): Promise<void> {
    if (this.reconnecting) return; // ignore duplicate triggers
    this.reconnecting = true;

    try {
      this.reconnectAttempts++;
      const waitMs = Math.min(
        2000 * 2 ** (this.reconnectAttempts - 1),
        5 * 60_000,
      );
      logger.warn(
        `Reconnecting in ${waitMs / 1000}s (attempt ${this.reconnectAttempts})`,
      );
      await delay(waitMs);
      await this.createSocket();
    } catch (err) {
      logger.error("❌ Error during reconnection: " + err);
    } finally {
      this.reconnecting = false;
    }
  }

  getSocket(): WASocket {
    if (!this.sock) {
      throw new Error("WhatsApp client not initialized");
    }
    return this.sock;
  }
}
export const whatsappClient = new WhatsAppClient();
