import { describe, expect, test } from "bun:test";
import { BaseCommand, Command, resolveCommands } from "./command";
import { Container, Service, Token } from "./container";

const MESSAGE = new Token<string>("Message");

@Service()
class Repository {
  readonly items: string[] = [];
}

@Service(Repository, MESSAGE)
class ExampleService {
  constructor(
    readonly repository: Repository,
    readonly message: string,
  ) {}

  run() {
    this.repository.items.push(this.message);
  }
}

@Command(
  { command: "/example", description: "Example command", requiresAdmin: true },
  ExampleService,
)
class ExampleCommand extends BaseCommand {
  constructor(readonly service: ExampleService) {
    super();
  }

  override async execute() {
    this.service.run();
  }
}

function container() {
  return new Container().value(MESSAGE, "hello");
}

describe("application container", () => {
  test("constructor dependencies are resolved lazily and shared per container", () => {
    const first = container();
    const second = container();
    const command = first.resolve(ExampleCommand);
    expect(command.service).toBe(first.resolve(ExampleService));
    expect(command.service.repository).toBe(first.resolve(Repository));
    expect(command.service.message).toBe("hello");
    expect(second.resolve(ExampleService)).not.toBe(command.service);
  });

  test("interface tokens and factories are singleton bindings", () => {
    const interfaceToken = new Token<{ value: number }>("Provider");
    let calls = 0;
    const scope = new Container().factory(interfaceToken, () => ({
      value: ++calls,
    }));
    expect(calls).toBe(0);
    expect(scope.resolve(interfaceToken)).toBe(scope.resolve(interfaceToken));
    expect(calls).toBe(1);
    expect(() => scope.value(interfaceToken, { value: 2 })).toThrow(
      "already registered",
    );
  });

  test("missing providers and cycles fail at composition time", () => {
    expect(() => new Container().resolve(ExampleService)).toThrow(
      "Unregistered dependency: Message",
    );
    const a = new Token<number>("A");
    const b = new Token<number>("B");
    const scope = new Container()
      .factory(a, (c) => c.resolve(b))
      .factory(b, (c) => c.resolve(a));
    expect(() => scope.resolve(a)).toThrow("Circular dependency: A");
  });

  test("decorated command metadata is available to the legacy dispatcher", async () => {
    const scope = container();
    const command = scope.resolve(ExampleCommand);
    const legacy = {
      command: "/legacy",
      description: "Legacy",
      execute: async () => {},
    };
    const handlers = resolveCommands(scope, [ExampleCommand, legacy]);
    expect(handlers).toEqual([command, legacy]);
    expect(command.command).toBe("/example");
    expect(command.description).toBe("Example command");
    expect(command.requiresAdmin).toBe(true);
    expect(command.requiresOwner).toBeUndefined();
    await command.execute();
    expect(scope.resolve(Repository).items).toEqual(["hello"]);
    expect(() => resolveCommands(scope, [ExampleCommand, command])).toThrow(
      "Duplicate command: /example",
    );
  });
});
