# Contributing

## Development principles

- Keep the core independent from individual integration providers.
- Prefer explicit interfaces and dependency direction.
- Avoid global mutable state and circular dependencies.
- Keep the initial architecture a modular monolith.
- Add tests for behavior and security boundaries.
- Never commit credentials or environment-specific secrets.

## Changes

1. Open an issue or describe the intended change.
2. Keep pull requests focused and reviewable.
3. Include tests and documentation for changed behavior.
4. Run formatting, linting, type checks, and tests before submitting.

## Commit messages

Use Conventional Commits, for example:

- `feat(integrations): add provider registry`
- `fix(security): enforce tool permission checks`
- `docs(architecture): document agent execution flow`
- `test(runtime): cover agent lifecycle`
