import { Commands } from "../commands.enum";
import { memberFlagCommand } from "./member-flag.command";

export const UnmuteCommand = memberFlagCommand({
  command: Commands.UNMUTE,
  description: "Admin/owner: stop deleting messages from a mentioned user",
  name: "unmute",
  wantFlagged: false,
  isFlagged: (gs, group, target) => gs.isMuted(group, target),
  apply: (gs, groupJid, target) => gs.removeMuted(groupJid, target),
  alreadyMessage: (label) => `🔊 @${label} no está muteado.`,
  successMessage: (label) => `🔊 @${label} desmuteado.`,
});
