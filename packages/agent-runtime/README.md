# @momken/agent-runtime

A provider-agnostic execution core and orchestration layer for Momken AI agents.

## Responsibilities

- Validate the agent, version, and tenant execution context.
- Ask a model provider for the next response or tool calls.
- Restrict tool availability to the immutable agent-version allowlist.
- Require a policy decision before every tool invocation.
- Pause when a tool requires human approval.
- Persist ordered conversation messages and approval requests through an optional persistence port.
- Coordinate queued, running, waiting-for-approval, and terminal run states through the run-store port.
- Publish lifecycle and tool execution events.
- Enforce a bounded execution-step limit.

## Deliberate boundaries

The package defines ports; the database package provides the Prisma implementation and durable event sink. A worker or application service is responsible for claiming queued work and invoking `AgentRunExecutionService`. Queue scheduling, retries, approval resumption, provider SDKs, credentials, and HTTP routing remain outside this core.

Tool authorization must be implemented as a fail-closed policy. The runtime never treats a model-generated tool call as authorization to execute that tool. Parallel tool-call batches remain rejected until durable approval resumption is implemented.
