import { buildRouletteHelp } from "../../core/casino/casino.menu";
import { Commands } from "../commands.enum";
import { createCasinoRulesCommand } from "./rules.command";

/**
 * Game-rules entry points, e.g. /roulette rules.
 * Betting stays on /r; admin table controls stay on /casino roulette.
 */
export const RouletteCommand = createCasinoRulesCommand({
  command: Commands.ROULETTE,
  description: "Casino game rules: /roulette rules",
  title: "Ruleta",
  usageLine: "`/roulette rules` — reglas y comandos",
  matches: (parts) => parts.length === 1 && parts[0] === "rules",
  help: buildRouletteHelp,
});
