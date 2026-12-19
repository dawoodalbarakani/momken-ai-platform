# Momken AI Platform

An independent, enterprise-oriented AI agent and integration platform.

Momken AI Platform provides a governed runtime for AI agents, tools, MCP servers, integrations, automations, and execution environments. Composio is supported as an optional integration provider—not as the platform's system of record or authorization authority.

## Project principles

- **Independent core:** Momken owns agent lifecycle, identity, authorization, policies, workflows, audit, and execution contracts.
- **Replaceable integrations:** Composio, native MCP, and custom connectors implement a common provider interface.
- **Secure by default:** least privilege, isolated credentials, explicit policy checks, auditable actions, and environment boundaries.
- **Modular monolith first:** clear package boundaries without premature microservices.
- **TypeScript first:** strict typing and explicit contracts.
- **Provider-neutral AI:** model providers are adapters, not runtime dependencies.

## Planned capabilities

- Agent registry and runtime
- Tool and integration registry
- Composio adapter and native MCP support
- MCP gateway
- Credential and connection management
- Policy, approval, and audit engines
- Skills and workflow orchestration
- Isolated execution workers
- Triggers, jobs, retries, and observability
- React-based administration studio

## Technology direction

- Node.js + TypeScript
- PostgreSQL
- Redis
- Fastify APIs
- MCP TypeScript SDK
- React + IBM Carbon for the administration UI
- Docker-based development and deployment

Specific libraries and infrastructure choices will be validated during implementation rather than treated as immutable requirements.

## Repository layout

```text
apps/
  api/                 # HTTP API
  worker/              # Background execution worker
  scheduler/           # Scheduled and trigger processing
  studio/              # Administration UI
packages/
  ai/                  # Agent runtime and model adapters
  integrations/        # Provider-neutral integration contracts
  automation/          # Jobs, triggers, and workflows
  security/            # Policies, approvals, and audit
  execution/           # Isolated execution contracts
  observability/       # Tracing and metrics
docs/
  architecture/
  decisions/
  roadmap/
```

## Getting started

The repository is currently at the foundation/scaffolding stage. Setup instructions, local development commands, and runnable services will be added with the first implementation milestone.

## Security

Never commit secrets, access tokens, private keys, customer data, or production environment files. See [SECURITY.md](SECURITY.md).

## Project status

**Status:** Initial project foundation  
**Default branch:** `main`

See [docs/roadmap/README.md](docs/roadmap/README.md) for the initial delivery sequence.
