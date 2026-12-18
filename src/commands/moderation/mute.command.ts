import { Commands } from "../commands.enum";
import { memberFlagCommand } from "./member-flag.command";

export const MuteCommand = memberFlagCommand({
  command: Commands.MUTE,
  description: "Admin/owner: delete every message from a mentioned user",
  name: "mute",
  wantFlagged: true,
  isFlagged: (gs, group, target) => gs.isMuted(group, target),
  apply: (gs, groupJid, target) => gs.addMuted(groupJid, target),
  alreadyMessage: (label) => `🔇 @${label} ya está muteado.`,
  successMessage: (label) => `🔇 @${label} muteado.`,
});
