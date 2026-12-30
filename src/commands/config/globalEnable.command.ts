import { Commands } from "../commands.enum";
import { GlobalToggleCommand } from "./globalCommand.toggle";

export class GlobalEnableCommand extends GlobalToggleCommand {
  command = Commands.GLOBALENABLE;
  description =
    "Owner: prender un comando en todos los grupos (sin nada: menú)";
  protected readonly enable = true;
}
