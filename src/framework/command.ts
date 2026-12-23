import type { proto } from "baileys";
import type { CommandHandler } from "../commands/command.interface";
import {
  Service,
  type Container,
  type Constructor,
  type Dependency,
  type Injected,
} from "./container";

type CommandMetadata = Omit<CommandHandler, "execute">;

const commands = new WeakMap<object, Readonly<CommandMetadata>>();

/** Declares command metadata and the constructor dependencies used by the container. */
export function Command<Deps extends Dependency[]>(
  metadata: CommandMetadata,
  ...inject: Deps
) {
  return (target: new (...args: Injected<Deps>) => BaseCommand): void => {
    commands.set(target, Object.freeze({ ...metadata }));
    Service(...inject)(target);
  };
}

/** Adapts decorated commands to the existing dispatcher and permissions. */
export abstract class BaseCommand implements CommandHandler {
  private get metadata(): Readonly<CommandMetadata> {
    const metadata = commands.get(this.constructor);
    if (!metadata)
      throw new Error(`Missing @Command on ${this.constructor.name}`);
    return metadata;
  }

  get command() {
    return this.metadata.command;
  }
  get description() {
    return this.metadata.description;
  }
  get requiresAdmin() {
    return this.metadata.requiresAdmin;
  }
  get requiresOwner() {
    return this.metadata.requiresOwner;
  }
  get requiresCasino() {
    return this.metadata.requiresCasino;
  }
  get locked() {
    return this.metadata.locked;
  }

  abstract execute(
    message: string,
    group: string,
    sender: string,
    msg?: proto.IWebMessageInfo,
  ): Promise<void>;
}

/** Resolve decorated classes alongside existing handler instances during migration. */
export function resolveCommands(
  container: Container,
  entries: readonly (Constructor<BaseCommand> | CommandHandler)[],
): CommandHandler[] {
  const handlers = entries.map((entry) =>
    typeof entry === "function" ? container.resolve(entry) : entry,
  );
  const names = new Set<string>();
  for (const handler of handlers) {
    const name = handler.command.toLowerCase();
    if (names.has(name))
      throw new Error(`Duplicate command: ${handler.command}`);
    names.add(name);
  }
  return handlers;
}
