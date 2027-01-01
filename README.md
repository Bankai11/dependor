# Dependor

[![npm](https://img.shields.io/npm/v/@wireupjs/core?label=%40wireupjs%2Fcore)](https://www.npmjs.com/package/@wireupjs/core)
[![library](https://img.shields.io/github/actions/workflow/status/Bankai11/dependor/ci-library.yml?branch=main&label=library)](https://github.com/Bankai11/dependor/actions/workflows/ci-library.yml)
[![cli](https://img.shields.io/github/actions/workflow/status/Bankai11/dependor/ci-cli.yml?branch=main&label=cli)](https://github.com/Bankai11/dependor/actions/workflows/ci-cli.yml)
[![website](https://img.shields.io/github/actions/workflow/status/Bankai11/dependor/ci-website.yml?branch=main&label=website)](https://github.com/Bankai11/dependor/actions/workflows/ci-website.yml)

Two tools in one repo:

- **Wireup** (`@wireupjs/core`, in [`dependor-di/`](./dependor-di/)): a small type-safe dependency injection container for Node.js and TypeScript. No runtime dependencies. [Published on npm](https://www.npmjs.com/package/@wireupjs/core).
- **Dependor CLI** (repo root, `bin/` and `lib/`): scores how risky an npm package is before you install it.

The docs site for Wireup lives in [`website/`](./website/) (Next.js 16).

## Wireup

No decorators, no reflection, no `reflect-metadata`. You describe the graph in plain code, the container checks it once at startup, and `inject()` returns typed instances.

```sh
npm install @wireupjs/core
```

```ts
import { asClass, asFunction, asValue, createContainer } from '@wireupjs/core';

class Database {
  constructor(readonly url: string) {}
}

class UserService {
  constructor(private readonly db: Database) {}
  list() { return `users from ${this.db.url}`; }
}

const container = createContainer({
  config:      asValue({ url: 'postgres://localhost/app' }),
  db:          asFunction((c: { url: string }) => new Database(c.url)).dependsOn('config').singleton(),
  userService: asClass(UserService).dependsOn('db'),
});

const users = container.inject('userService'); // UserService
users.list();

container.inject('nope'); // compile error: not registered
```

### API

| Builder | Resolves to | Default lifetime |
|---|---|---|
| `asValue(v)` | `v` | always singleton |
| `asFunction(fn)` | `fn(...deps)` | transient |
| `asClass(C)` | `new C(...deps)` | transient |

Chain with `.dependsOn(...names)`, `.singleton()` or `.transient()`. The container exposes `inject(name)`, `has(name)` and `names()`.

- Missing dependencies and cycles throw when the container is created, with the full path (`a -> b -> a`).
- Definitions and the container are frozen.
- Ships ESM and CommonJS, with `.d.ts` for both.

### Errors

| Error | Thrown when |
|---|---|
| `InvalidDefinitionError` | A definition is malformed or uses a reserved name (`__proto__`, `constructor`, `prototype`) |
| `UnknownDependencyError` | Something depends on a name that isn't registered |
| `CircularDependencyError` | The graph has a cycle. `error.path` holds it, e.g. `['a', 'b', 'a']` |

All three extend `DependorError`. Errors thrown by your own factories are passed through untouched.

Full docs, API reference and security notes: [`dependor-di/README.md`](./dependor-di/README.md).

## Dependor CLI

Install from source:

```sh
git clone https://github.com/Bankai11/dependor.git
cd dependor
npm install
npm link   # optional, puts `dependor` on your PATH
```

```sh
dependor check lodash
```

```text
==================================
  🔍 DEPENDOR ANALYSIS REPORT
==================================

Package:               lodash
Conflict Risk:         12%
Behavioral Complexity: 48
Maintainer Risk:       21
Rollback Difficulty:   35

Final Risk Score: 28 / 100
==================================
```

| Score | Meaning |
|---|---|
| 0-30 | Low risk |
| 31-60 | Medium risk, review it first |
| 61-100 | High risk, look for alternatives |

### What it looks at

| Analyzer | Checks |
|---|---|
| Conflict predictor | Version-range clashes and peer-dependency mismatches across transitive deps |
| Behavioral fingerprint | Tarball structure, file entropy and entry-point complexity |
| Multi-dimensional scorer | Maintainer activity, download trends |
| Rollback simulator | How hard the package would be to remove later |
| Alternative generator | Native-code replacements for the dependency |

Each input is normalized to 0-100, then weighted:

```text
Final Risk Score =
    Conflict Risk          × 0.20
  + Behavioral Complexity  × 0.20
  + Maintainer Risk        × 0.30
  + Rollback Difficulty    × 0.30
```

The CLI reads live data from the npm registry, so it needs network access.

## Development

```text
bin/dependor.js       CLI entry point (yargs)
lib/                  CLI analyzers
dependor-di/          @wireupjs/core (TypeScript)
website/              docs site (Next.js 16)
.github/workflows/    CI per project, npm publish
```

| Project | Commands |
|---|---|
| Library | `cd dependor-di && npm ci && npm run check` |
| CLI | `npm install && npm start -- check <package>` |
| Website | `cd website && npm ci && npm run dev` |

CI workflows are path-filtered per project. Library releases are published by [`publish.yml`](./.github/workflows/publish.yml) when a GitHub release is created.

Security issues: see [`dependor-di/SECURITY.md`](./dependor-di/SECURITY.md).

## License

MIT
