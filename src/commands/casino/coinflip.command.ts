import { buildCoinflipHelp } from "../../core/casino/casino.menu";
import { Commands } from "../commands.enum";
import { createCasinoRulesCommand } from "./rules.command";

/**
 * Game-rules entry points, e.g. /coinflip rules.
 * Flips stay on /cf — no admin table (always available when casino is on).
 */
export const CoinflipCommand = createCasinoRulesCommand({
  command: Commands.COINFLIP,
  description: "Casino game rules: /coinflip rules",
  title: "Coinflip",
  usageLine: "`/coinflip rules` — reglas y comandos",
  matches: (parts) => parts.length === 1 && parts[0] === "rules",
  help: buildCoinflipHelp,
});
