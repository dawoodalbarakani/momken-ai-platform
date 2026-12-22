# Delivery Roadmap

The platform is delivered as vertical slices. Each milestone must leave the repository coherent, typed, documented, and testable.

## Milestone 0 — Platform foundation

- [x] Independent repository and TypeScript workspace
- [x] Provider-neutral integration contract and optional Composio adapter boundary
- [x] Architecture and security principles
- [x] Align stack with Next.js, React, shadcn/ui v4, Tailwind CSS v4, Prisma, PostgreSQL, and Redis
- [x] Establish the platform foundation branch
- [x] Add runnable web application shell with Arabic/English locale routing
- [x] Add PostgreSQL/Redis local development services
- [x] Add Prisma multi-tenant foundation schema and migration workflow
- [x] Add CI checks, formatting, linting, and test conventions

## Milestone 1 — Identity and tenant foundation

- [ ] Tenant, organization, membership, invitation, and user models
- [x] Username/password authentication with secure password hashing and persistent tenant-scoped sessions
- [x] Initial tenant RBAC roles and permission contract
- [ ] Tenant context enforcement and cross-tenant isolation tests (next hardening task)
- [ ] Audit event foundation

## Milestone 2 — Agent and model foundation

- [ ] Agent registry, lifecycle, and immutable versions
- [ ] Model-provider contracts and provider routing
- [ ] Agent sessions, tasks, and bounded memory interfaces
- [ ] Usage metering, cost budgets, and quotas
- [ ] Agent test/evaluation contracts

## Milestone 3 — Tools, MCP, and integrations

- [ ] Provider registry and capability normalization
- [ ] Native MCP client/server lifecycle and tool gateway
- [ ] Optional Composio adapter implementation
- [ ] Custom REST/OpenAPI connector framework
- [ ] Credential references and secret-vault boundary
- [ ] Tool schema validation and contract tests

## Milestone 4 — Workflow and execution

- [ ] Single-agent and multi-agent orchestration
- [ ] Visual workflow definitions and versioning
- [ ] Durable jobs, triggers, retries, timeouts, and idempotency
- [ ] Human approval gates for sensitive actions
- [ ] Isolated execution workers and dead-letter handling

## Milestone 5 — Administration and operations

- [ ] Agent Builder, Skills, workflow editor, and integration management
- [ ] Execution history, audit explorer, tracing, and monitoring
- [ ] Billing plans, subscriptions, quotas, and usage reports
- [ ] Arabic/English UI, RTL/LTR, responsive layouts, and themes
- [ ] Accessibility and end-to-end coverage

## Milestone 6 — Deployment and commercial readiness

- [ ] Shared SaaS tenant provisioning
- [ ] Dedicated tenant deployment profile
- [ ] Self-hosted and on-premises deployment profile
- [ ] Backup/restore, upgrade, and tenant data export procedures
- [ ] Security review, threat model, and release checklist

## Delivery rules

- Keep a modular monolith until a measured operational need justifies a service split.
- No production side effect without authorization and, where configured, human approval.
- Every tenant-owned record and query must be tenant-scoped.
- Do not claim compliance certifications without independent validation.
- Keep the main branch stable; develop in focused branches and merge through reviewed pull requests.
