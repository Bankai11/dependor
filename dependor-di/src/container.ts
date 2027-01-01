import { assertValidServiceName, isDefinition } from './definitions.js';
import { CircularDependencyError, InvalidDefinitionError, UnknownDependencyError } from './errors.js';
import type { Container, ContainerOptions, Definitions, Resolved, ServiceName } from './types.js';

// Null prototype so a name like `toString` can't resolve to Object.prototype.
function snapshotDefinitions<Defs extends Definitions>(definitions: Defs): Defs {
  if (typeof definitions !== 'object' || definitions === null || Array.isArray(definitions)) {
    throw new InvalidDefinitionError('createContainer expects a plain object of definitions');
  }

  const snapshot: Record<string, Definitions[string]> = Object.create(null) as Record<
    string,
    Definitions[string]
  >;

  for (const name of Object.keys(definitions)) {
    assertValidServiceName(name);
    const definition: unknown = definitions[name];
    if (!isDefinition(definition)) {
      throw new InvalidDefinitionError(
        `Definition for "${name}" must be created with asValue, asFunction or asClass`,
      );
    }
    snapshot[name] = definition;
  }

  return Object.freeze(snapshot) as Defs;
}

function assertDependenciesExist(definitions: Definitions): void {
  for (const name of Object.keys(definitions)) {
    for (const dependency of definitions[name]!.dependencies) {
      if (!Object.hasOwn(definitions, dependency)) {
        throw new UnknownDependencyError(dependency, name);
      }
    }
  }
}

function assertAcyclic(definitions: Definitions): void {
  const done = new Set<string>();
  const visiting = new Set<string>();
  const path: string[] = [];

  const visit = (name: string): void => {
    if (done.has(name)) return;
    if (visiting.has(name)) {
      const start = path.indexOf(name);
      throw new CircularDependencyError([...path.slice(start), name]);
    }

    visiting.add(name);
    path.push(name);
    for (const dependency of definitions[name]!.dependencies) {
      visit(dependency);
    }
    path.pop();
    visiting.delete(name);
    done.add(name);
  };

  for (const name of Object.keys(definitions)) {
    visit(name);
  }
}

/**
 * Validates the whole graph before resolving anything.
 *
 * @throws {InvalidDefinitionError}
 * @throws {UnknownDependencyError}
 * @throws {CircularDependencyError}
 */
export function createContainer<Defs extends Definitions>(
  definitions: Defs,
  options: ContainerOptions = {},
): Container<Defs> {
  const snapshot = snapshotDefinitions(definitions);
  assertDependenciesExist(snapshot);
  assertAcyclic(snapshot);

  const singletons = new Map<string, unknown>();

  const resolve = (name: string): unknown => {
    const definition = snapshot[name]!;

    if (definition.lifetime === 'singleton' && singletons.has(name)) {
      return singletons.get(name);
    }

    // Cache after build returns, so a singleton that threw is retried next time.
    const instance = definition.build(definition.dependencies.map(resolve));

    if (definition.lifetime === 'singleton') {
      singletons.set(name, instance);
    }
    return instance;
  };

  const serviceNames: readonly ServiceName<Defs>[] = Object.freeze(
    Object.keys(snapshot) as ServiceName<Defs>[],
  );

  if (options.eager !== false) {
    for (const name of serviceNames) {
      if (snapshot[name]!.lifetime === 'singleton') {
        resolve(name);
      }
    }
  }

  const container: Container<Defs> = {
    definitions: snapshot,

    inject<K extends ServiceName<Defs>>(name: K): Resolved<Defs[K]> {
      if (typeof name !== 'string' || !Object.hasOwn(snapshot, name)) {
        throw new UnknownDependencyError(String(name));
      }
      return resolve(name) as Resolved<Defs[K]>;
    },

    has(name: string): name is ServiceName<Defs> {
      return typeof name === 'string' && Object.hasOwn(snapshot, name);
    },

    names(): readonly ServiceName<Defs>[] {
      return serviceNames;
    },
  };

  return Object.freeze(container);
}
