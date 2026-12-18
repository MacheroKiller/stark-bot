import { buildSicBoHelp } from "../../core/casino/casino.menu";
import { Commands } from "../commands.enum";
import { createCasinoRulesCommand } from "./rules.command";

/**
 * Game-rules entry points, e.g. /sic bo rules.
 * Betting stays on /sb; admin table controls stay on /casino sic bo.
 */
export const SicCommand = createCasinoRulesCommand({
  command: Commands.SIC,
  description: "Casino game rules: /sic bo rules",
  title: "Sic Bo",
  usageLine: "`/sic bo rules` — reglas y comandos",
  matches: (parts) =>
    parts.length === 2 && parts[0] === "bo" && parts[1] === "rules",
  help: buildSicBoHelp,
});
