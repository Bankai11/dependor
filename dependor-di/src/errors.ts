// Factory and constructor errors are never wrapped in these; they propagate as thrown.

export class DependorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DependorError';
  }
}

export class InvalidDefinitionError extends DependorError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidDefinitionError';
  }
}

export class UnknownDependencyError extends DependorError {
  readonly dependency: string;

  /** `undefined` when the name came from a direct `inject` call. */
  readonly requestedBy: string | undefined;

  constructor(dependency: string, requestedBy?: string) {
    const suffix = requestedBy === undefined ? '' : ` (required by "${requestedBy}")`;
    super(`Unknown dependency "${dependency}"${suffix}`);
    this.name = 'UnknownDependencyError';
    this.dependency = dependency;
    this.requestedBy = requestedBy;
  }
}

export class CircularDependencyError extends DependorError {
  /** Closed path, e.g. `['a', 'b', 'c', 'a']`. */
  readonly path: readonly string[];

  constructor(path: readonly string[]) {
    super(`Circular dependency detected: ${path.join(' -> ')}`);
    this.name = 'CircularDependencyError';
    this.path = Object.freeze([...path]);
  }
}
