/**
 * Coinflip — pure game logic + in-memory per-player cooldown + spin GIF.
 * Always on when casino is enabled (no table machine).
 * Keep WhatsApp command handlers outside this folder.
 */

export { flipCoin, isCoinSide, type CoinSide } from "./coin";
export { didCallWin } from "./coinflip.evaluate";
export {
  COINFLIP_ODDS,
  getCoinflipOdds,
  payoutAmount,
  profitAmount,
} from "./coinflip.payouts";
export {
  COINFLIP_COOLDOWN_MS,
  CoinflipCooldown,
  coinflipCooldown,
} from "./coinflip.cooldown";
export { renderCoinflipGif } from "./coinflip.render";
export {
  easeInOutQuad,
  easeOutCubic,
  encodeCoinflipGif,
  landingFlipDegrees,
  spinFramePose,
} from "./coinflip.gif";
export {
  buildCoinflipSvg,
  COINFLIP_SVG_HEIGHT,
  COINFLIP_SVG_WIDTH,
  visibleSideAtAngle,
  type CoinflipFramePose,
} from "./coinflip.svg";
