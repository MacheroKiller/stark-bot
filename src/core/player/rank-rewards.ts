import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import { removeLidSuffix } from "../../shared/utils/jid/jid";

/**
 * Daily message-ranking rewards by position (1-based index 0).
 * 1st 1000, 2nd 700, 3rd 500, then smaller amounts down the ranking.
 */
export const MESSAGE_RANK_REWARDS = [
  1000, 700, 500, 400, 300, 200, 150, 100, 75, 50,
] as const;

const MEDALS = ["🥇", "🥈", "🥉"] as const;

export function rewardForRank(position: number): number {
  if (!Number.isSafeInteger(position) || position < 1) return 0;
  return MESSAGE_RANK_REWARDS[position - 1] ?? 0;
}

export type RankRewardLine = {
  whatsappId: string;
  position: number;
  amount: number;
};

export function formatRankRewardMessage(
  lines: readonly RankRewardLine[],
): string {
  const body = lines.map((line) => {
    const medal = MEDALS[line.position - 1] ?? `${line.position}.`;
    return `${medal} @${removeLidSuffix(line.whatsappId)} · puesto ${line.position} · +${formatCopCurrency(line.amount)}`;
  });

  return ["🏆 *Premio diario del ranking de mensajes*", ...body].join("\n");
}
