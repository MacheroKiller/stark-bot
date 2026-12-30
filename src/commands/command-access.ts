import { Commands } from "./commands.enum";

/** Commands `/globaldisable` cannot turn off: the owner needs them to recover. */
export const GLOBAL_DISABLE_EXEMPT: readonly string[] = [
  Commands.APPROVE,
  Commands.REJECT,
  Commands.GROUPCONFIG,
  Commands.GLOBALDISABLE,
  Commands.GLOBALENABLE,
  Commands.CASINO,
  Commands.PAY,
  Commands.GIVE,
  Commands.IA,
  Commands.INVOKE,
  Commands.ENABLE,
  Commands.DISABLE,
];

/** The bot's master switch can never be turned off per group. */
export const GROUP_OVERRIDE_EXEMPT: readonly string[] = [
  Commands.ENABLE,
  Commands.DISABLE,
];
