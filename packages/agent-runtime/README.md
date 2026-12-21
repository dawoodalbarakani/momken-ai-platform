# @momken/agent-runtime

A provider-agnostic execution core for Momken AI agents.

## Responsibilities

- Validate the agent, version, and tenant execution context.
- Ask a model provider for the next response or tool calls.
- Restrict tool availability to the immutable agent-version allowlist.
- Require a policy decision before every tool invocation.
- Pause when a tool requires human approval.
- Publish lifecycle and tool execution events.
- Enforce a bounded execution-step limit.
- Accept one tool call per model turn until durable approval resumption is implemented; parallel batches fail before any side effect.

## Deliberate boundaries

This package does not own persistence, queues, retries, approval resumption, provider SDKs, credentials, or HTTP routing. Application services own those concerns and inject the model, policy, tool, and event adapters.

Tool authorization must be implemented as a fail-closed policy. The runtime never treats a model-generated tool call as authorization to execute that tool.
