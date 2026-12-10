import { describe, expect, test } from "bun:test";
import {
  formatRankRewardMessage,
  MESSAGE_RANK_REWARDS,
  rewardForRank,
} from "./rank-rewards";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

describe("rewardForRank", () => {
  test("paga 1000, 700 y 500 a los tres primeros", () => {
    expect(rewardForRank(1)).toBe(1000);
    expect(rewardForRank(2)).toBe(700);
    expect(rewardForRank(3)).toBe(500);
  });

  test("sigue bajando según el puesto y termina después del top", () => {
    expect(rewardForRank(4)).toBe(400);
    expect(rewardForRank(MESSAGE_RANK_REWARDS.length)).toBe(50);
    expect(rewardForRank(MESSAGE_RANK_REWARDS.length + 1)).toBe(0);
    expect(rewardForRank(0)).toBe(0);
  });
});

describe("formatRankRewardMessage", () => {
  test("lista puesto y premio", () => {
    const text = formatRankRewardMessage([
      { whatsappId: "111@lid", position: 1, amount: 1000 },
      { whatsappId: "222@lid", position: 2, amount: 700 },
    ]);

    expect(text).toContain("Premio diario del ranking de mensajes");
    expect(text).toContain(`puesto 1 · +${formatCopCurrency(1000)}`);
    expect(text).toContain(`puesto 2 · +${formatCopCurrency(700)}`);
    expect(text).toContain("@111");
  });
});
