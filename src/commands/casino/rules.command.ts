import type { proto } from "baileys";
import { sendMessageToGroup } from "../../core/whatsapp/send-message";
import type { CommandHandler } from "../command.interface";
import { requireGroup } from "../shared/require-group";

type RulesCommandOptions = {
  command: string;
  description: string;
  title: string;
  /** Shown under the title when args do not match `matches`. */
  usageLine: string;
  matches: (parts: string[]) => boolean;
  help: () => string;
};

/** Shared `/game rules` handlers for casino help screens. */
export function createCasinoRulesCommand(
  opts: RulesCommandOptions,
): new () => CommandHandler {
  const usage = [`*${opts.title}*`, "", opts.usageLine].join("\n");

  return class implements CommandHandler {
    command = opts.command;
    description = opts.description;
    requiresCasino = true;

    async execute(
      message: string,
      groupSender: string,
      _userSender: string,
      _msgObj?: proto.IWebMessageInfo,
    ): Promise<void> {
      if (!(await requireGroup(groupSender, usage))) return;

      const parts = message
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((p) => p.toLowerCase());

      if (opts.matches(parts)) {
        await sendMessageToGroup(groupSender, opts.help());
        return;
      }

      await sendMessageToGroup(groupSender, usage);
    }
  };
}
