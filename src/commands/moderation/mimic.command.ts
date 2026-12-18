import { Commands } from "../commands.enum";
import { memberFlagCommand } from "./member-flag.command";

export const MimicCommand = memberFlagCommand({
  command: Commands.MIMIC,
  description: "Admin/owner: echo a user's text with vowels replaced by i",
  name: "mimic",
  wantFlagged: true,
  isFlagged: (gs, group, target) => gs.isMimicked(group, target),
  apply: (gs, groupJid, target) => gs.addMimicked(groupJid, target),
  alreadyMessage: (label) => `🗣️ @${label} ya tiene mimic activo.`,
  successMessage: (label) => `🗣️ Mimic activado para @${label}.`,
});
