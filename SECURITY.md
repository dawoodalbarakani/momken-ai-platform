# Security Policy

## Reporting a vulnerability

Do not disclose vulnerabilities in public issues. Until a dedicated security contact is published, report suspected vulnerabilities privately to the repository owner through GitHub's private vulnerability reporting feature.

## Security principles

- Apply least-privilege access to users, agents, tools, and execution workers.
- Keep provider credentials in a dedicated secret store; never expose them to model context.
- Enforce Momken authorization and policy checks before every tool execution.
- Treat tool output, web pages, files, and external events as untrusted input.
- Isolate development, staging, and production environments.
- Record security-relevant actions in an append-only audit trail.
- Do not log secrets or sensitive request payloads.
