import { sumDice, type DieValue } from "./dice";
import type { SicBoBet } from "./sic-bo.bets";

export type SicBoDice = readonly [DieValue, DieValue, DieValue];

export function isTriple(dice: SicBoDice): boolean {
  return dice[0] === dice[1] && dice[1] === dice[2];
}

export function countFace(dice: SicBoDice, face: number): number {
  return dice.filter((d) => d === face).length;
}

/**
 * Returns true if the bet wins for the given roll.
 * small/big/odd/even lose on any triple.
 */
export function didBetWin(bet: SicBoBet, dice: SicBoDice): boolean {
  const total = sumDice(dice);

  switch (bet.type) {
    case "total":
      return bet.value === total;

    case "small":
      return !isTriple(dice) && total >= 4 && total <= 10;

    case "big":
      return !isTriple(dice) && total >= 11 && total <= 17;

    case "odd":
      return !isTriple(dice) && total % 2 === 1;

    case "even":
      return !isTriple(dice) && total % 2 === 0;

    case "single":
      return bet.value != null && countFace(dice, bet.value) >= 1;

    case "double":
      return bet.value != null && countFace(dice, bet.value) >= 2;

    case "triple":
      return (
        bet.value != null &&
        isTriple(dice) &&
        countFace(dice, bet.value) === 3
      );

    default:
      return false;
  }
}
