import type { CallEndReason } from "baileys-voip";

export type InvokeCallEndKind = "rejected" | "hung_up";

const RINGING_STATUSES = new Set(["offering", "ringing"]);

/** Maps a finished invoke call to a group notice, or null when nobody needs one. */
export function classifyInvokeCallEnd(opts: {
  previousStatus: string;
  endReason?: CallEndReason;
}): InvokeCallEndKind | null {
  if (opts.endReason?.by !== "peer") return null;
  if (RINGING_STATUSES.has(opts.previousStatus)) return "rejected";
  return "hung_up";
}

export function invokeCallEndText(
  kind: InvokeCallEndKind,
  tag: string,
): string {
  return kind === "rejected"
    ? `📵 ${tag} rechazó la llamada.`
    : `📴 ${tag} colgó la llamada.`;
}
