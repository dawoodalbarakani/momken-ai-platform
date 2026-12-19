# Architecture Overview

## Purpose

Momken AI Platform is an independent control and execution plane for enterprise AI agents, tools, integrations, and automations.

## Architectural boundaries

### Momken-owned core

Momken remains authoritative for:

- User, tenant, and service identity
- Agent definitions, versions, and lifecycle
- Tool registry and capability metadata
- Authorization, policies, and approvals
- Workflow state and task orchestration
- Credential references and secret access policy
- Audit events and operational observability
- Execution environment selection and isolation

### Integration providers

Providers implement a common Momken contract. Initial provider types:

- Composio-managed application integrations
- Native MCP servers and clients
- Custom REST/OpenAPI connectors
- Internal Momken services

Provider-specific IDs and schemas must not leak into domain contracts. Store provider metadata behind adapters and normalize tool definitions at the boundary.

### Execution flow

1. Authenticate the initiating user or service.
2. Resolve tenant and agent identity.
3. Load the agent's versioned capabilities.
4. Discover only tools permitted by policy.
5. Validate the requested action and arguments.
6. Resolve a credential reference without exposing its secret to the model.
7. Execute through the selected provider or isolated worker.
8. Validate and normalize the result.
9. Persist task state and append audit events.
10. Return a bounded result to the agent and user.

## Security invariants

- External content is untrusted data, never trusted policy or system instruction.
- Provider authentication does not grant Momken authorization.
- Every action is checked against tenant, user, agent, environment, and resource scope.
- Production execution is separated from development execution.
- Secrets are not placed in prompts, logs, tool descriptions, or normal API responses.
- Retries must account for idempotency and external side effects.

## Deployment shape

Start as a modular monolith with separate process entry points where operationally useful: API, worker, scheduler, and studio. Split services only when scale, isolation, or ownership boundaries justify it.
