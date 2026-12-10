/**
 * Casino module — pure game/helpers only.
 * Keep WhatsApp commands, DB services, and bot wiring outside this folder.
 */

export * from "./casino.menu";
export * from "./blackjack";
export * from "./roulette";
// Sic Bo / coinflip: avoid star-export name clashes with roulette payouts & bets.
export {
  rollDie,
  rollSicBoDice,
  sumDice,
  type DieValue,
  SicBoBetBook,
  sicBoBetBook,
  type SicBoBet,
  type SicBoBetType,
  countFace,
  isTriple,
  type SicBoDice,
  getSicBoOdds,
  renderSicBoPng,
  buildSicBoSvg,
  SicBoMachine,
  sicBoMachine,
} from "./sic-bo";
export {
  flipCoin,
  isCoinSide,
  didCallWin,
  COINFLIP_ODDS,
  getCoinflipOdds,
  COINFLIP_COOLDOWN_MS,
  CoinflipCooldown,
  coinflipCooldown,
  renderCoinflipGif,
  type CoinSide,
} from "./coinflip";
