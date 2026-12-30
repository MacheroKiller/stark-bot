import type { Boom } from "@hapi/boom";
import { DisconnectReason, type WASocket } from "baileys";
import { mkdir } from "fs/promises";
import path from "path";
import logger from "../../../shared/utils/logger/logger";
import QRCode from "qrcode";
import { pairingState } from "../pairing-state";

const QR_PATH = path.join(process.cwd(), "auth", "qr.png");
let qrViewerOpened = false;

async function writeQrImage(qr: string): Promise<void> {
  await mkdir(path.dirname(QR_PATH), { recursive: true });
  await QRCode.toFile(QR_PATH, qr, { width: 256, margin: 1 });
}

/**
 * Registers connection-related events for the WhatsApp socket.
 * Manages QR code handling, reconnections, and session persistence.
 */
export function registerConnectionEvents(
  sock: WASocket,
  onReconnect: () => void,
) {
  sock.ev.on(
    "connection.update",
    async ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        pairingState.setQr(qr);
        await writeQrImage(qr);
        logger.info(
          "Escanea el QR (WhatsApp → Dispositivos vinculados). Archivo:",
          { path: QR_PATH },
        );

        if (process.env.QR_IN_TERMINAL === "true") {
          console.log(
            await QRCode.toString(qr, {
              type: "terminal",
              small: true,
              margin: 1,
            }),
          );
        }

        if (process.platform === "win32" && !qrViewerOpened) {
          qrViewerOpened = true;
          Bun.spawn(["cmd", "/c", "start", "", QR_PATH], {
            stdout: "ignore",
            stderr: "ignore",
          });
        }
      }

      if (connection === "close") {
        pairingState.setDisconnected();
        const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
        logger.warn("Connection closed", {
          statusCode,
          error: lastDisconnect?.error?.message,
        });
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        logger.warn("Connection closed. Reconnecting: " + shouldReconnect);

        if (shouldReconnect) {
          onReconnect();
        } else {
          logger.error("Logged out.");
        }
      } else if (connection === "open") {
        pairingState.setConnected();
        logger.info("✅ WhatsApp connection established!");
      }
    },
  );
}
