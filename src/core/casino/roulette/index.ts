/**
 * Roulette — European wheel, MP4 spin render (WhatsApp gifPlayback), in-memory machine.
 * Keep WhatsApp command handlers outside this folder.
 */

export {
  EUROPEAN_ORDER,
  POCKET_COUNT,
  SECTOR_DEGREES,
  isEuropeanNumber,
  landingRotationDegrees,
  pocketColor,
  pocketIndex,
  spinEuropean,
  type EuropeanNumber,
  type PocketColor,
} from "./wheel";
export { buildRouletteSvg, ROULETTE_SVG_SIZE } from "./roulette.svg";
export {
  easeOutCubic,
  encodeRouletteGif,
  spinFrameRotation,
} from "./roulette.gif";
export { renderRouletteGif } from "./roulette.render";
export {
  RouletteBetBook,
  rouletteBetBook,
  type PlaceBetResult,
  type RouletteBet,
  type RouletteBetType,
} from "./roulette.bets";
export { didBetWin } from "./roulette.evaluate";
export {
  getRouletteOdds,
  payoutAmount,
  profitAmount,
} from "./roulette.payouts";
export { RouletteMachine, rouletteMachine } from "./roulette.machine";
