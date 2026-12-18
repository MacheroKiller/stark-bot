import { buildBlackjackHelp } from "../../core/casino/casino.menu";
import { Commands } from "../commands.enum";
import { createCasinoRulesCommand } from "./rules.command";

export const BlackjackCommand = createCasinoRulesCommand({
  command: Commands.BLACKJACK,
  description: "Casino game rules: /blackjack rules",
  title: "Blackjack",
  usageLine: "`/blackjack rules` — reglas y comandos",
  matches: (parts) => parts.length === 1 && parts[0] === "rules",
  help: buildBlackjackHelp,
});
