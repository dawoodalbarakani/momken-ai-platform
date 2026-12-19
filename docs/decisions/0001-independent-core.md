# ADR 0001: Keep the Momken Core Independent from Integration Providers

- Status: Accepted
- Date: 2026-12-19

## Context

The platform needs broad application coverage and managed authentication, while retaining long-term control over identity, authorization, agent behavior, workflows, and audit records.

## Decision

Composio is an optional integration provider behind a Momken-owned adapter. Native MCP and custom connectors are first-class alternatives. Momken owns its core domain contracts and authorization decisions.

## Consequences

- Provider integrations can be replaced without redesigning the agent runtime.
- Provider-specific schemas must be normalized at adapter boundaries.
- Momken must implement its own authorization, audit, and workflow state.
- Integration coverage may differ by provider and must be capability-discovered.
