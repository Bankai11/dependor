export type Lifetime = 'singleton' | 'transient';

export type DefinitionKind = 'value' | 'function' | 'class';

export type Constructor<T, Args extends readonly unknown[] = readonly unknown[]> = new (
  ...args: Args
) => T;

export type Factory<T, Args extends readonly unknown[] = readonly unknown[]> = (
  ...args: Args
) => T;

/** Immutable. Builder methods return a new frozen definition. */
export interface Definition<T> {
  readonly kind: DefinitionKind;
  readonly lifetime: Lifetime;

  /** Service names, passed to the factory or constructor in this order. */
  readonly dependencies: readonly string[];

  /** @throws {InvalidDefinitionError} on a value definition or a reserved name. */
  dependsOn(...names: readonly string[]): Definition<T>;

  singleton(): Definition<T>;

  /** @throws {InvalidDefinitionError} on a value definition. */
  transient(): Definition<T>;

  /** @internal */
  readonly build: (resolvedDependencies: readonly unknown[]) => T;
}

export type Definitions = Readonly<Record<string, Definition<unknown>>>;

export type Resolved<D> = D extends Definition<infer T> ? T : never;

export type ServiceName<Defs extends Definitions> = Extract<keyof Defs, string>;

export interface ContainerOptions {
  /**
   * Instantiate singletons at creation so factory errors surface at startup.
   * The graph is validated up front either way. Defaults to `true`.
   */
  readonly eager?: boolean;
}

export interface Container<Defs extends Definitions> {
  /** Frozen snapshot; later changes to the object passed in are ignored. */
  readonly definitions: Defs;

  /**
   * Factory and constructor errors propagate unchanged, and a failed
   * resolution is not cached.
   *
   * @throws {UnknownDependencyError} if `name` is not registered.
   */
  inject<K extends ServiceName<Defs>>(name: K): Resolved<Defs[K]>;

  has(name: string): name is ServiceName<Defs>;

  /** In definition order. */
  names(): readonly ServiceName<Defs>[];
}
