import { existsSync } from "fs";
import { readFile } from "fs/promises";
import { dirname, join, resolve } from "path";
import { Readable } from "stream";
import { fileURLToPath } from "url";
import { spawn } from "child_process";
import {
  AudioPlayerStatus,
  CallStatus,
  StreamType,
  createAudioPlayer,
  createAudioResource,
  createCallManager,
  type Call,
  type CallEndReason,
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

/** Repo `assets/audio/` — resolved from this file so cwd / Docker WORKDIR quirks don't matter. */
const AUDIO_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../assets/audio",
);

/** Source clip (ogg). */
export const INVOKE_AUDIO_PATH = join(AUDIO_DIR, "bot.ogg");
/** Pre-baked s16le mono 16 kHz — preferred on servers (no FFmpeg at answer time). */
export const INVOKE_PCM_PATH = join(AUDIO_DIR, "bot.s16le");

let manager: CallManager | null = null;

/** Cached s16le mono 16 kHz PCM for the invoke clip. */
let invokePcm: Buffer | null = null;
let invokePcmPromise: Promise<Buffer> | null = null;

function ensureFfmpegPath(): string {
  const path =
    typeof ffmpegPath === "string" && ffmpegPath.length > 0
      ? ffmpegPath
      : "ffmpeg";
  process.env.FFMPEG_PATH = path;
  return path;
}

async function decodeOggToPcm(audioPath: string): Promise<Buffer> {
  const ff = ensureFfmpegPath();
  const chunks: Buffer[] = [];
  await new Promise<void>((resolveDone, reject) => {
    const child = spawn(
      ff,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        audioPath,
        "-f",
        "s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        "pipe:1",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.stderr.on("data", (c: Buffer) => {
      stderr += c.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolveDone();
        return;
      }
      reject(
        new Error(
          `FFmpeg decode failed (exit ${code}): ${stderr.slice(-400)}`,
        ),
      );
    });
  });
  return Buffer.concat(chunks);
}

/**
 * Loads invoke PCM once: prefers `bot.s16le`, else decodes `bot.ogg`.
 * Safe to call while ringing so answer → play stays fast.
 */
export function preloadInvokeAudio(): Promise<Buffer> {
  if (invokePcm) return Promise.resolve(invokePcm);
  if (invokePcmPromise) return invokePcmPromise;

  invokePcmPromise = (async () => {
    if (existsSync(INVOKE_PCM_PATH)) {
      invokePcm = await readFile(INVOKE_PCM_PATH);
      logger.info("[voip] Invoke PCM loaded from disk", {
        bytes: invokePcm.length,
        path: INVOKE_PCM_PATH,
      });
      return invokePcm;
    }

    if (!existsSync(INVOKE_AUDIO_PATH)) {
      throw new Error(
        `Invoke audio missing. Expected ${INVOKE_PCM_PATH} or ${INVOKE_AUDIO_PATH}`,
      );
    }

    invokePcm = await decodeOggToPcm(INVOKE_AUDIO_PATH);
    logger.info("[voip] Invoke audio decoded from ogg", {
      bytes: invokePcm.length,
      path: INVOKE_AUDIO_PATH,
    });
    return invokePcm;
  })().catch((error) => {
    invokePcmPromise = null;
    throw error;
  });

  return invokePcmPromise;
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
  void preloadInvokeAudio().catch((error: unknown) => {
    logger.warn("[voip] Invoke audio preload failed", { error });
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

async function playRawPcmOnCall(call: Call, pcm: Buffer): Promise<void> {
  const player = createAudioPlayer({
    behaviors: { noSubscriber: "play" },
  });

  try {
    call.subscribe(player);
    player.play(
      createAudioResource(Readable.from(pcm), { inputType: StreamType.Raw }),
    );

    await new Promise<void>((resolveDone, reject) => {
      const onIdle = (
        _from: { status: string },
        to: { status: string },
      ) => {
        if (to.status === AudioPlayerStatus.Idle) {
          cleanupListeners();
          resolveDone();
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

      setTimeout(() => {
        cleanupListeners();
        resolveDone();
      }, 60_000);
    });

    await new Promise((r) => setTimeout(r, HANGUP_AFTER_SPEECH_MS));
  } finally {
    player.stop();
  }
}

async function playFileOnCall(call: Call, filePath: string): Promise<void> {
  ensureFfmpegPath();
  const player = createAudioPlayer({
    behaviors: { noSubscriber: "play" },
  });

  try {
    call.subscribe(player);
    player.play(createAudioResource(filePath));

    await new Promise<void>((resolveDone, reject) => {
      const onIdle = (
        _from: { status: string },
        to: { status: string },
      ) => {
        if (to.status === AudioPlayerStatus.Idle) {
          cleanupListeners();
          resolveDone();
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

      setTimeout(() => {
        cleanupListeners();
        resolveDone();
      }, 60_000);
    });

    await new Promise((r) => setTimeout(r, HANGUP_AFTER_SPEECH_MS));
  } finally {
    player.stop();
  }
}

async function speakOnCall(call: Call, text: string): Promise<void> {
  if (process.platform !== "win32") {
    throw new Error(
      "TTS fallback only works on Windows; deploy assets/audio/bot.s16le (or bot.ogg)",
    );
  }
  ensureFfmpegPath();
  const { wavPath, cleanup } = await synthesizeSpeechWav(text);
  try {
    await playFileOnCall(call, wavPath);
  } finally {
    await cleanup();
  }
}

/** Plays preloaded PCM, or falls back to file / Windows TTS. */
async function playOnCall(
  call: Call,
  opts: { speakText: string; pcm?: Buffer | null },
): Promise<void> {
  if (opts.pcm && opts.pcm.length > 0) {
    await playRawPcmOnCall(call, opts.pcm);
    return;
  }

  // Last chance: read PCM / ogg from disk now (preload may have raced).
  try {
    const pcm = await preloadInvokeAudio();
    await playRawPcmOnCall(call, pcm);
    return;
  } catch (error) {
    logger.warn("[voip] Invoke audio unavailable; trying TTS", { error });
  }

  await speakOnCall(call, opts.speakText);
}

export type PlaceVoiceCallOptions = {
  /**
   * @deprecated Ignored — invoke always uses bundled `assets/audio/bot.*`.
   * Kept so call sites that still pass `audioPath` keep compiling.
   */
  audioPath?: string;
  /** Spoken via TTS when bundled audio is missing (Windows only). */
  speakText?: string;
  /** Fired once the call reaches Active (answered). */
  onActive?: () => void | Promise<void>;
  /** Fired once when the call ends, with who ended it. */
  onEnded?: (info: {
    previousStatus: CallStatus;
    endReason?: CallEndReason;
  }) => void | Promise<void>;
};

/**
 * Places a 1:1 voice call to `jid` (PN or LID). When answered, plays the
 * bundled invoke clip and hangs up shortly after.
 * Rings until answered, declined, or {@link INVOKE_RING_TIMEOUT_MS}.
 */
export async function placeVoiceCall(
  jid: string,
  opts: PlaceVoiceCallOptions = {},
): Promise<Call> {
  const speakText = opts.speakText?.trim() || DEFAULT_INVOKE_SPEECH;
  const calls = getManager();

  // Decode / load while ringing so Active → first frame is near-instant.
  const pcmReady = preloadInvokeAudio().catch((error: unknown) => {
    logger.warn("[voip] Invoke preload during ring failed", { error });
    return null;
  });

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
  call.on(CallStatus.Ended, (from, to) => {
    clearTimeout(ringTimer);
    void Promise.resolve(
      opts.onEnded?.({
        previousStatus: from.status,
        endReason: to.endReason,
      }),
    ).catch((error: unknown) => {
      logger.warn("[voip] onEnded callback failed", { error });
    });
  });

  let spoke = false;
  call.on(CallStatus.Active, () => {
    if (spoke) return;
    spoke = true;
    void (async () => {
      try {
        // Notify the group in parallel — never block playback for WhatsApp send.
        void Promise.resolve(opts.onActive?.()).catch((error: unknown) => {
          logger.warn("[voip] onActive callback failed", { error });
        });

        const pcm = await pcmReady;
        await playOnCall(call, { speakText, pcm });
      } catch (error) {
        logger.error("[voip] Failed to play audio on answered call", { error });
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
