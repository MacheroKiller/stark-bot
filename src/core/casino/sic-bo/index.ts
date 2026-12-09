/**
 * Sic Bo — pure game logic + SVG board render + in-memory machine.
 * Keep WhatsApp command handlers outside this folder.
 */

export {
  rollDie,
  rollSicBoDice,
  sumDice,
  type DieValue,
} from "./dice";
export {
  SicBoBetBook,
  sicBoBetBook,
  type PlaceBetResult,
  type SicBoBet,
  type SicBoBetType,
} from "./sic-bo.bets";
export {
  countFace,
  didBetWin,
  isTriple,
  type SicBoDice,
} from "./sic-bo.evaluate";
export {
  getSicBoOdds,
  payoutAmount,
  profitAmount,
} from "./sic-bo.payouts";
export { renderSicBoPng } from "./sic-bo.render";
export { buildSicBoSvg } from "./sic-bo.svg";
export { SicBoMachine, sicBoMachine } from "./sic-bo.machine";
