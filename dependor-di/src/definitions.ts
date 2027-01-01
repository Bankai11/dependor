import { InvalidDefinitionError } from './errors.js';
import type { Constructor, Definition, DefinitionKind, Factory, Lifetime } from './types.js';

// Prototype-pollution guard: service names end up as object keys.
const FORBIDDEN_NAMES: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

/** @internal */
export function assertValidServiceName(name: unknown): asserts name is string {
  if (typeof name !== 'string' || name.length === 0) {
    throw new InvalidDefinitionError(
      `Service names must be non-empty strings, received ${describe(name)}`,
    );
  }
  if (FORBIDDEN_NAMES.has(name)) {
    throw new InvalidDefinitionError(`Service name "${name}" is reserved and cannot be used`);
  }
}

function describe(value: unknown): string {
  if (typeof value === 'string') return `"${value}"`;
  if (value === null) return 'null';
  return typeof value;
}

class DefinitionImpl<T> implements Definition<T> {
  readonly kind: DefinitionKind;
  readonly lifetime: Lifetime;
  readonly dependencies: readonly string[];
  readonly build: (resolvedDependencies: readonly unknown[]) => T;

  constructor(
    kind: DefinitionKind,
    lifetime: Lifetime,
    dependencies: readonly string[],
    build: (resolvedDependencies: readonly unknown[]) => T,
  ) {
    this.kind = kind;
    this.lifetime = lifetime;
    this.dependencies = Object.freeze([...dependencies]);
    this.build = build;
    Object.freeze(this);
  }

  dependsOn(...names: readonly string[]): Definition<T> {
    if (this.kind === 'value') {
      throw new InvalidDefinitionError('A value definition cannot declare dependencies');
    }
    for (const name of names) {
      assertValidServiceName(name);
    }
    return new DefinitionImpl(this.kind, this.lifetime, names, this.build);
  }

  singleton(): Definition<T> {
    return new DefinitionImpl(this.kind, 'singleton', this.dependencies, this.build);
  }

  transient(): Definition<T> {
    if (this.kind === 'value') {
      throw new InvalidDefinitionError('A value definition is always a singleton');
    }
    return new DefinitionImpl(this.kind, 'transient', this.dependencies, this.build);
  }
}

/**
 * `instanceof` against the unexported class, so a look-alike object is rejected.
 *
 * @internal
 */
export function isDefinition(candidate: unknown): candidate is Definition<unknown> {
  return candidate instanceof DefinitionImpl;
}

/** Always a singleton; the value is returned as-is. */
export function asValue<T>(value: T): Definition<T> {
  return new DefinitionImpl<T>('value', 'singleton', [], () => value);
}

/**
 * Transient by default. Dependencies are passed positionally.
 *
 * @throws {InvalidDefinitionError} if `factory` is not a function.
 */
export function asFunction<T, Args extends readonly unknown[]>(
  factory: Factory<T, Args>,
): Definition<T> {
  if (typeof factory !== 'function') {
    throw new InvalidDefinitionError(`asFunction expects a function, received ${describe(factory)}`);
  }
  return new DefinitionImpl<T>('function', 'transient', [], (deps) => factory(...(deps as Args)));
}

/**
 * Transient by default. Dependencies are passed positionally to the constructor.
 *
 * @throws {InvalidDefinitionError} if `Class` is not a function.
 */
export function asClass<T, Args extends readonly unknown[]>(
  Class: Constructor<T, Args>,
): Definition<T> {
  if (typeof Class !== 'function') {
    throw new InvalidDefinitionError(`asClass expects a class, received ${describe(Class)}`);
  }
  return new DefinitionImpl<T>('class', 'transient', [], (deps) => new Class(...(deps as Args)));
}
