import type { RouletteBet } from "./roulette.bets";
import { isEuropeanNumber, pocketColor } from "./wheel";

export function didBetWin(bet: RouletteBet, result: number): boolean {
  if (!isEuropeanNumber(result)) return false;

  switch (bet.type) {
    case "straight":
      return bet.values.includes(result);
    case "red":
      return pocketColor(result) === "red";
    case "black":
      return pocketColor(result) === "black";
    case "even":
      return result !== 0 && result % 2 === 0;
    case "odd":
      return result !== 0 && result % 2 === 1;
    default:
      return false;
  }
}
