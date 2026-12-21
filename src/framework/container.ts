export type Constructor<T = unknown> = new (...args: never[]) => T;

/** Runtime identity for dependencies that are represented by a TypeScript interface. */
export class Token<T> {
  declare readonly type: T;

  constructor(readonly name: string) {}
}

export type Dependency<T = unknown> = Constructor<T> | Token<T>;

export type Injected<Deps extends Dependency[]> = {
  [Index in keyof Deps]: Deps[Index] extends Dependency<infer Value>
    ? Value
    : never;
};

type Factory<T> = (container: Container) => T;

const dependencies = new WeakMap<Constructor, readonly Dependency[]>();

/** Declares constructor dependencies explicitly, in their parameter order. */
export function Service<Deps extends Dependency[]>(...inject: Deps) {
  return (target: new (...args: Injected<Deps>) => unknown): void => {
    dependencies.set(target, inject);
  };
}

/** A lazy singleton container. Instances belong to this container, not the decorator. */
export class Container {
  private readonly instances = new Map<Dependency, unknown>();
  private readonly factories = new Map<Dependency, Factory<unknown>>();
  private readonly resolving = new Set<Dependency>();

  value<T>(dependency: Dependency<T>, value: T): this {
    this.assertUnbound(dependency);
    this.instances.set(dependency, value);
    return this;
  }

  factory<T>(dependency: Dependency<T>, factory: Factory<T>): this {
    this.assertUnbound(dependency);
    this.factories.set(dependency, factory);
    return this;
  }

  private assertUnbound(dependency: Dependency): void {
    if (this.instances.has(dependency) || this.factories.has(dependency))
      throw new Error(`Dependency already registered: ${dependency.name}`);
  }

  resolve<T>(dependency: Dependency<T>): T {
    if (this.instances.has(dependency))
      return this.instances.get(dependency) as T;
    if (this.resolving.has(dependency)) {
      throw new Error(`Circular dependency: ${dependency.name}`);
    }

    const factory = this.factories.get(dependency);
    const inject =
      typeof dependency === "function"
        ? dependencies.get(dependency)
        : undefined;
    if (!factory && !inject)
      throw new Error(`Unregistered dependency: ${dependency.name}`);

    this.resolving.add(dependency);
    try {
      const instance = factory
        ? factory(this)
        : Reflect.construct(
            dependency as Constructor,
            inject!.map((token) => this.resolve(token)),
          );
      this.instances.set(dependency, instance);
      return instance as T;
    } finally {
      this.resolving.delete(dependency);
    }
  }
}
