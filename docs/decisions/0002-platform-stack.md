# ADR 0002: Adopt the Momken Platform Application Stack

- Status: Accepted
- Date: 2026-12-21

## Context

The initial repository established a provider-neutral TypeScript integration boundary but left the web stack and UI direction inconsistent with the approved product requirements.

## Decision

Adopt the following baseline:
- Next.js App Router, React 19, and TypeScript for the web application.
- shadcn/ui v4 and Tailwind CSS v4 for UI primitives and styling.
- Arabic and English locale-aware routing, RTL/LTR support, responsive design, and light/dark themes.
- Node.js + TypeScript modular monolith for API, workers, and scheduler.
- PostgreSQL and Prisma for persistence; Redis for cache and ephemeral coordination.
- pnpm workspaces and strict TypeScript.
- Shared SaaS, dedicated, self-hosted, and on-premises deployment profiles.

## Consequences

- IBM Carbon and other competing UI systems are not part of this platform baseline.
- Domain logic remains outside Next.js presentation components.
- Prisma schema and migrations are versioned with the repository.
- Package versions and runtime compatibility must be verified in CI.
- Microservices are not introduced without a documented operational justification.
