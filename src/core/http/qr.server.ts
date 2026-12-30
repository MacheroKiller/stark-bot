import { createHash, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import logger from "../../shared/utils/logger/logger";
import { type PairingState, pairingState } from "../whatsapp/pairing-state";
import { renderQrPage } from "./qr-page";

export const DEFAULT_HTTP_PORT = 3000;

/** Who can see the QR can link the bot to their own WhatsApp account. */
const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export type QrServerDeps = {
  /** Password for HTTP Basic auth (any username). */
  token: string;
  state: Pick<PairingState, "snapshot">;
  renderSvg?: (qr: string) => Promise<string>;
};

function renderQrSvg(qr: string): Promise<string> {
  return QRCode.toString(qr, { type: "svg", margin: 1 });
}

/** Constant-time comparison (hashing first makes lengths equal). */
function sameSecret(a: string, b: string): boolean {
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(a), hash(b));
}

function isAuthorized(request: Request, token: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme?.toLowerCase() !== "basic" || !encoded) return false;

  const decoded = Buffer.from(encoded, "base64").toString("utf8");
  const separator = decoded.indexOf(":");
  if (separator < 0) return false;
  return sameSecret(decoded.slice(separator + 1), token);
}

function text(
  body: string,
  status: number,
  headers: Record<string, string> = {},
) {
  return new Response(body, {
    status,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      ...headers,
    },
  });
}

/**
 * Request handler for the pairing page. `GET /health` is public; `GET /qr`
 * needs Basic auth with the token. Kept apart from `Bun.serve` for tests.
 */
export function createQrRequestHandler({
  token,
  state,
  renderSvg = renderQrSvg,
}: QrServerDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    const { pathname } = new URL(request.url);
    if (request.method !== "GET") return text("Method not allowed", 405);
    if (pathname === "/health") return text("ok", 200);
    if (pathname !== "/qr") return text("Not found", 404);

    if (!isAuthorized(request, token)) {
      return text("Unauthorized", 401, {
        "WWW-Authenticate": 'Basic realm="stark-bot", charset="UTF-8"',
      });
    }

    const snapshot = state.snapshot();
    const svg =
      snapshot.status === "qr" ? await renderSvg(snapshot.qr) : undefined;

    return new Response(renderQrPage(snapshot, svg), {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  };
}

/**
 * Starts the pairing page when `QR_PAGE_TOKEN` is set; otherwise does
 * nothing, so no port is opened by default. Listens on `PORT` (Railway sets
 * it) or 3000.
 */
export function startQrServer(
  env: NodeJS.ProcessEnv = process.env,
): ReturnType<typeof Bun.serve> | null {
  const token = env.QR_PAGE_TOKEN?.trim();
  if (!token) {
    logger.info("QR page disabled (QR_PAGE_TOKEN not set)");
    return null;
  }

  const port = Number(env.PORT) || DEFAULT_HTTP_PORT;
  const handle = createQrRequestHandler({ token, state: pairingState });
  const server = Bun.serve({
    port,
    async fetch(request) {
      try {
        return await handle(request);
      } catch (error) {
        logger.error("QR page request failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        return text("Internal error", 500);
      }
    },
  });

  logger.info(`🌐 QR page listening on port ${server.port} (GET /qr)`);
  return server;
}
