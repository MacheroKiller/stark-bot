/**
 * WhatsApp pairing status, kept in memory for the QR page.
 * The QR string is never persisted or logged.
 */

/** Baileys rotates the QR about every 20 s; older than this is stale. */
export const QR_MAX_AGE_MS = 60_000;

export type PairingSnapshot =
  | { status: "connected" }
  | { status: "qr"; qr: string }
  | { status: "waiting" };

export class PairingState {
  private qr: { value: string; at: number } | null = null;
  private connected = false;

  constructor(private readonly now: () => number = Date.now) {}

  /** A new QR arrived: the session is not linked. */
  setQr(qr: string): void {
    this.qr = { value: qr, at: this.now() };
    this.connected = false;
  }

  /** The socket opened: no QR is needed anymore. */
  setConnected(): void {
    this.qr = null;
    this.connected = true;
  }

  /** The socket closed: wait for the next QR or reconnection. */
  setDisconnected(): void {
    this.connected = false;
  }

  snapshot(): PairingSnapshot {
    if (this.connected) return { status: "connected" };
    if (this.qr && this.now() - this.qr.at <= QR_MAX_AGE_MS) {
      return { status: "qr", qr: this.qr.value };
    }
    return { status: "waiting" };
  }
}

export const pairingState = new PairingState();
