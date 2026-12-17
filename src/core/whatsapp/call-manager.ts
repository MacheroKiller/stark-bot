import {
  AudioPlayerStatus,
  CallStatus,
  createAudioPlayer,
  createAudioResource,
  createCallManager,
  type Call,
  type CallManager,
} from "baileys-voip";
import type { WASocket } from "baileys";
import ffmpegPath from "ffmpeg-static";
import logger from "../../shared/utils/logger/logger";
import { synthesizeSpeechWav } from "./tts-wav";

/** How long an unanswered outgoing invoke call may ring before we hang up. */
const INVOKE_RING_TIMEOUT_MS = 45_000;
/** Hang up shortly after the spoken message finishes. */
const HANGUP_AFTER_SPEECH_MS = 1_200;

const DEFAULT_INVOKE_SPEECH = "va jugar o que perro triple hijueputa";

let manager: CallManager | null = null;

function ensureFfmpegPath(): void {
  if (typeof ffmpegPath === "string" && ffmpegPath.length > 0) {
    process.env.FFMPEG_PATH = ffmpegPath;
  }
}

/**
 * Binds (or rebinds) the VoIP call manager to the current Baileys socket.
 * Must be called after every successful socket create / reconnect.
 */
export function bindCallManager(sock: WASocket): void {
  void unbindCallManager();
  ensureFfmpegPath();
  manager = createCallManager(sock);
  manager.on("error", (error: unknown) => {
    logger.error("[voip] Call manager error", { error });
  });
  logger.info("[voip] Call manager bound to socket");
}

/** Tears down the call manager (hangs up active calls, untaps the socket). */
export async function unbindCallManager(): Promise<void> {
  const current = manager;
  manager = null;
  if (!current) return;
  try {
    await current.destroy();
  } catch (error) {
    logger.warn("[voip] Failed to destroy call manager", { error });
  }
}

function getManager(): CallManager {
  if (!manager) {
    throw new Error("Call manager not ready (WhatsApp socket not bound)");
  }
  return manager;
}

async function speakOnCall(call: Call, text: string): Promise<void> {
  ensureFfmpegPath();
  const { wavPath, cleanup } = await synthesizeSpeechWav(text);
  const player = createAudioPlayer({
    behaviors: { noSubscriber: "play" },
  });

  try {
    call.subscribe(player);
    const resource = createAudioResource(wavPath);
    player.play(resource);

    await new Promise<void>((resolve, reject) => {
      const onIdle = (
        _from: { status: string },
        to: { status: string },
      ) => {
        if (to.status === AudioPlayerStatus.Idle) {
          cleanupListeners();
          resolve();
        }
      };
      const onError = (error: unknown) => {
        cleanupListeners();
        reject(error instanceof Error ? error : new Error(String(error)));
      };
      const cleanupListeners = () => {
        player.off("stateChange", onIdle);
        player.off("error", onError);
      };
      player.on("stateChange", onIdle);
      player.on("error", onError);

      // Safety if idle never fires.
      setTimeout(() => {
        cleanupListeners();
        resolve();
      }, 30_000);
    });

    await new Promise((r) => setTimeout(r, HANGUP_AFTER_SPEECH_MS));
  } finally {
    player.stop();
    await cleanup();
  }
}

export type PlaceVoiceCallOptions = {
  /** Spoken when the peer answers. Defaults to an invoke notice. */
  speakText?: string;
  /** Fired once the call reaches Active (answered). */
  onActive?: () => void | Promise<void>;
};

/**
 * Places a 1:1 voice call to `jid` (PN or LID). When answered, speaks
 * {@link PlaceVoiceCallOptions.speakText} and hangs up shortly after.
 * Rings until answered, declined, or {@link INVOKE_RING_TIMEOUT_MS}.
 */
export async function placeVoiceCall(
  jid: string,
  opts: PlaceVoiceCallOptions = {},
): Promise<Call> {
  const speakText = opts.speakText?.trim() || DEFAULT_INVOKE_SPEECH;
  const calls = getManager();
  const call = await calls.place(jid);

  call.on("stateChange", (from, to) => {
    logger.info("[voip] Call state", {
      id: call.id,
      from: from.status,
      to: to.status,
      endReason: to.endReason,
    });
  });

  // Auto hang-up if nobody picks up — avoid leaving the bot "on a call" forever.
  const ringTimer = setTimeout(() => {
    if (
      call.status === CallStatus.Offering ||
      call.status === CallStatus.Ringing
    ) {
      void call.hangup().catch((error: unknown) => {
        logger.warn("[voip] Hangup after ring timeout failed", { error });
      });
    }
  }, INVOKE_RING_TIMEOUT_MS);
  call.on(CallStatus.Ended, () => clearTimeout(ringTimer));

  let spoke = false;
  call.on(CallStatus.Active, () => {
    if (spoke) return;
    spoke = true;
    void (async () => {
      try {
        await opts.onActive?.();
        await speakOnCall(call, speakText);
      } catch (error) {
        logger.error("[voip] Failed to speak on answered call", { error });
      } finally {
        if (call.status !== CallStatus.Ended) {
          await call.hangup().catch((error: unknown) => {
            logger.warn("[voip] Hangup after speech failed", { error });
          });
        }
      }
    })();
  });

  return call;
}
