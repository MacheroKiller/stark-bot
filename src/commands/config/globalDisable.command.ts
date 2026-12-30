import { Commands } from "../commands.enum";
import { GlobalToggleCommand } from "./globalCommand.toggle";

export class GlobalDisableCommand extends GlobalToggleCommand {
  command = Commands.GLOBALDISABLE;
  description = "Owner: apagar un comando en todos los grupos (sin nada: menú)";
  protected readonly enable = false;
}
