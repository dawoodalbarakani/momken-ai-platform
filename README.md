# Momken AI Platform

Momken AI is an enterprise Agentic AI platform for building, governing, deploying, and operating AI agents across business systems. It combines a multi-tenant SaaS control plane with flexible dedicated, self-hosted, and on-premises deployment options.

## Product direction

The platform serves organizations across industries through reusable agent capabilities and sector-specific solutions. The first commercial product is **Momken Business Agent**: a governed business assistant that can answer operational questions, analyze connected business data, identify exceptions such as low stock, and prepare actions (for example purchase-order drafts) for authorized human approval.

Planned specialist agents include HR, Finance, and Healthcare Operations. Professional services cover ERP/CRM/database integration, MCP server development, workflow automation, and enterprise agent deployment.

## Core principles

- **Momken owns the control plane:** tenant identity, users, agent lifecycle, authorization, policies, approvals, workflows, audit, and execution contracts.
- **Provider-neutral AI and integrations:** model providers, native MCP, custom connectors, and optional managed integration providers are replaceable adapters.
- **Human governance:** explicit permissions, approval gates for sensitive/side-effecting actions, audit trails, and environment boundaries.
- **Secure multi-tenancy:** tenant-scoped data access, least privilege, credential isolation, usage limits, and operational controls.
- **Modular monolith first:** clear domain boundaries and independently runnable processes without premature microservices.
- **Arabic-first, multilingual UX:** Arabic and English, RTL/LTR switching, accessible responsive layouts, and light/dark themes.
- **Deployment flexibility:** shared cloud SaaS, dedicated tenant environments, self-hosted, and on-premises installations.

## Technology baseline

| Area | Standard |
|---|---|
| Web application | Next.js App Router, React 19, TypeScript |
| UI system | shadcn/ui v4, Tailwind CSS v4, Radix primitives |
| Localization | Arabic and English; RTL/LTR; locale-aware routing |
| API and background processes | Node.js + TypeScript; modular monolith |
| Data | PostgreSQL, Prisma ORM |
| Cache and ephemeral coordination | Redis |
| Workspace | pnpm monorepo |
| Agent/integration interfaces | Provider adapters, MCP, Skills, workflow contracts |
| Quality | strict TypeScript, automated tests, linting, CI |

Package manifests currently use semver ranges. A generated and committed pnpm lockfile is a required release gate to pin the full dependency graph. Do not introduce IBM Carbon, another competing component system, or a second styling framework.

## Platform capabilities

- Multi-tenant organizations, memberships, roles, and resource permissions
- Agent catalog, builder, versions, sessions, memory, and lifecycle management
- Single-agent and multi-agent orchestration
- Visual workflows, triggers, schedules, retries, and durable execution
- MCP server/client registry, tool discovery, Skills, and connector adapters
- Model-provider routing and usage/cost controls
- Human approvals, policy evaluation, audit events, and execution history
- Testing, evaluations, monitoring, tracing, and operational dashboards
- Billing plans, subscriptions, metering, and tenant quotas
- Arabic/English administration studio and customer workspace

## Repository layout

```text
apps/
  web/                 # Next.js customer workspace and administration studio
  api/                 # Node.js HTTP API
  worker/              # Background and agent execution
  scheduler/           # Scheduled triggers and jobs
packages/
  integrations-core/   # Provider-neutral integration contracts
  composio-adapter/    # Optional Composio adapter
  database/            # Prisma schema and database access
  ...                  # Domain packages added by bounded capability
docs/
  architecture/
  decisions/
  roadmap/
```

## Getting started

The repository is being upgraded in incremental, reviewable milestones. See [the roadmap](docs/roadmap/README.md) and [architecture overview](docs/architecture/overview.md). See the [deployment guide](docs/deployment/README.md) for the Docker Compose deployment profile.

### Local development

1. Install Node.js 22 and pnpm 10.
2. Copy `.env.example` to `.env` and adjust local values.
3. Start PostgreSQL and Redis: `pnpm dev:services`.
4. Install dependencies: `pnpm install`.
5. Generate Prisma Client and apply migrations: `pnpm db:generate && pnpm db:migrate`.
6. Start the API with `pnpm dev:api` and the web app with `pnpm dev` in separate terminals.
7. The web app is available at `http://localhost:3000/ar`; the API listens on port `4000`.

The initial API exposes liveness/readiness checks and tenant-scoped username/password sessions. Create the first tenant owner with the one-time `bootstrap:admin` command described in the deployment guide. The initial UI supports Arabic/English locale routing and light/dark themes.

## Security

Never commit secrets, access tokens, private keys, customer data, or production environment files. See [SECURITY.md](SECURITY.md).

## Project status

**Status:** Platform foundation in progress  
**Default branch:** `main`  
**Current implementation branch:** `feat/platform-foundation`
