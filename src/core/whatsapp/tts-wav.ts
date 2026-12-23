import { spawn } from "child_process";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

/**
 * Synthesizes `text` to a WAV file via Windows SAPI (System.Speech).
 * Returns the path; caller must delete the temp directory when done.
 */
export async function synthesizeSpeechWav(text: string): Promise<{
  wavPath: string;
  cleanup: () => Promise<void>;
}> {
  const dir = await mkdtemp(join(tmpdir(), "stark-tts-"));
  const wavPath = join(dir, "speak.wav");
  const scriptPath = join(dir, "speak.ps1");

  // Escape for a PowerShell single-quoted string ('' = literal ').
  const escaped = text.replace(/'/g, "''");
  const script = [
    "Add-Type -AssemblyName System.Speech",
    "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer",
    `$synth.SetOutputToWaveFile('${wavPath.replace(/'/g, "''")}')`,
    `$synth.Speak('${escaped}')`,
    "$synth.Dispose()",
  ].join("\r\n");

  await writeFile(scriptPath, script, "utf8");

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
      ],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`TTS failed (exit ${code}): ${stderr.slice(-400)}`));
    });
  });

  return {
    wavPath,
    cleanup: async () => {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}
