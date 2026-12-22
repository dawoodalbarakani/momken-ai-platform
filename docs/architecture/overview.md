# Architecture Overview

## System shape

Momken is a multi-tenant enterprise Agentic AI platform built as a **modular monolith** with independently runnable web, API, worker, and scheduler processes. Shared domain packages define contracts and business rules. Extract a service only when scaling, security isolation, or team ownership provides a measurable reason.

## Control plane ownership

Momken is authoritative for:
- Tenants, organizations, users, memberships, roles, and permissions
- Agent definitions, immutable versions, lifecycle, sessions, and tasks
- Model routing policy, usage budgets, and cost metering
- Tool registry, MCP server/client metadata, Skills, and capability policies
- Workflow definitions, runs, approvals, and durable job state
- Credential references, secret access policy, and environment boundaries
- Audit events, operational telemetry, and billing entitlements

External model and integration providers are adapters. Provider authentication never grants Momken authorization.

## Technology baseline

- Next.js App Router + React 19 + TypeScript for the web experience
- shadcn/ui v4 + Tailwind CSS v4 for the UI system
- Arabic/English locale routing with RTL/LTR direction and theme support
- Node.js + TypeScript for API and background processes
- PostgreSQL with Prisma for durable relational data
- Redis for cache, ephemeral coordination, and queue primitives where appropriate
- pnpm workspaces; strict TypeScript; automated tests and CI

## Logical modules

The initial bounded contexts are Identity & Tenancy, Authorization, Agents, Models, Integrations, MCP, Skills, Workflows, Execution, Approvals, Audit, Usage & Billing, Notifications, and Observability. Keep dependencies explicit and point inward toward domain contracts.

## Execution flow

1. Authenticate the user or service and establish tenant context.
2. Resolve the requested agent version and its allowed capabilities.
3. Evaluate tenant, actor, agent, environment, and resource policies.
4. Validate tool arguments against trusted normalized schemas.
5. Require human approval when policy or action risk demands it.
6. Resolve credential references without exposing secrets to model context.
7. Execute through an adapter or isolated worker with correlation and idempotency identifiers.
8. Normalize and bound the result; treat external output as untrusted data.
9. Persist task/workflow state and append audit events.
10. Meter usage and return only the authorized result.

## Multi-tenancy and data

Tenant-owned entities carry an explicit tenant scope. Database access must derive tenant scope from authenticated context, not user-supplied query filters. Enforce isolation in repositories/services and add negative cross-tenant tests. Database row-level security may be added as defense in depth after connection-pooling behavior is validated.

## Deployment profiles

Support shared cloud SaaS, dedicated tenant environments, self-hosted installations, and on-premises deployments through configuration and deployment profiles—not separate product forks.

## UI requirements

The web app is Arabic-first with English support, locale-aware routes, correct document direction, responsive layouts, accessible controls, and light/dark themes. shadcn/ui v4 and Tailwind CSS v4 are the only approved component/styling baseline.
