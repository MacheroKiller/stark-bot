import { Commands } from "../commands.enum";
import { memberFlagCommand } from "./member-flag.command";

export const UnmimicCommand = memberFlagCommand({
  command: Commands.UNMIMIC,
  description: "Admin/owner: stop mimicking a mentioned user",
  name: "unmimic",
  wantFlagged: false,
  isFlagged: (gs, group, target) => gs.isMimicked(group, target),
  apply: (gs, groupJid, target) => gs.removeMimicked(groupJid, target),
  alreadyMessage: (label) => `🗣️ @${label} no tiene mimic activo.`,
  successMessage: (label) => `🗣️ Mimic desactivado para @${label}.`,
});
