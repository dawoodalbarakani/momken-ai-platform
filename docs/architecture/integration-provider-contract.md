# Integration Provider Contract

## Purpose

The integration provider contract isolates Momken from vendor-specific tool catalogs, authentication flows, and execution APIs.

## Rules

1. Providers may discover capabilities and execute requests, but may not make Momken authorization decisions.
2. Every execution request carries tenant, actor, agent, environment, and correlation identifiers.
3. The caller must authorize the action before invoking a provider.
4. Provider tool IDs are mapped to stable Momken tool IDs.
5. Provider errors are normalized; secrets and raw credentials are never returned.
6. Side-effecting operations require idempotency handling where supported.
7. Tool schemas are treated as untrusted external input and validated before exposure to an agent.

## Initial providers

- Composio adapter
- Native MCP adapter
- Custom REST/OpenAPI adapter

## Current implementation status

The shared TypeScript interfaces and Composio adapter boundary are scaffolded. Discovery, execution, authentication lifecycle, schema validation, and contract tests remain to be implemented.
