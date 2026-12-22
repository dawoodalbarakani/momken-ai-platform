# Deployment Guide

## Current release scope

This deployment profile runs the Next.js web shell, Fastify API, PostgreSQL, and Redis as separate containers. It is a deployable **foundation**, not a claim that all planned SaaS features (agent orchestration, billing, visual builder, or production integrations) are complete.

## Requirements

- Docker Engine and Docker Compose v2
- A Linux host with persistent storage and a supported TLS reverse proxy/load balancer
- DNS and HTTPS configured at the edge
- Strong unique URL-safe secrets for PostgreSQL and Redis (use base64url characters so the database URL remains valid)

## Production environment

Create a deployment environment file outside version control with:

```env
POSTGRES_USER=momken
POSTGRES_PASSWORD=replace-with-a-long-random-secret
POSTGRES_DB=momken_ai
REDIS_PASSWORD=replace-with-another-long-random-secret
WEB_PORT=3000
```

Do not use the development credentials from `docker-compose.yml` in production. Restrict database and Redis ports to the private Docker network. Publish only the web entry point; route API traffic through a trusted reverse proxy when the frontend begins using authenticated API calls.

## Deploy

```bash
docker compose --env-file .env.production -f docker-compose.deploy.yml build
docker compose --env-file .env.production -f docker-compose.deploy.yml up -d
docker compose --env-file .env.production -f docker-compose.deploy.yml ps
```

Apply migrations before opening the application to users:

```bash
docker compose --env-file .env.production -f docker-compose.deploy.yml run --rm api pnpm db:deploy
```

Bootstrap the first tenant owner using one-time environment variables. Use a strong password and remove the variables after the command:

```bash
docker compose --env-file .env.production -f docker-compose.deploy.yml run --rm \\
  -e BOOTSTRAP_TENANT_NAME -e BOOTSTRAP_TENANT_SLUG \\
  -e BOOTSTRAP_ADMIN_USERNAME -e BOOTSTRAP_ADMIN_PASSWORD api \\
  pnpm --filter @momken/api bootstrap:admin
```

## Health checks

- API liveness: `GET /health/live`
- API readiness (includes PostgreSQL): `GET /health/ready`
- Web: `GET /` redirects to the Arabic landing page at `/ar`

## Operations checklist

- Terminate TLS at a trusted reverse proxy and configure forwarded headers carefully.
- Back up PostgreSQL and test restore procedures before production use.
- Persist PostgreSQL and Redis volumes; define retention and monitoring.
- Rotate database, Redis, and provider secrets; use a secret manager for managed deployments.
- Configure firewall rules, log shipping, alerting, and resource limits.
- Review cookie, CORS, CSRF, and reverse-proxy settings before exposing authenticated browser flows.
- Run CI and a staging smoke test before each production rollout.

## Known release limitations

The initial UI is a localized foundation page; it is not yet the authenticated administration console. The API currently provides username/password session endpoints and health checks. Redis is provisioned but not yet used by application code. There is no production deployment target or DNS configured by this repository.
