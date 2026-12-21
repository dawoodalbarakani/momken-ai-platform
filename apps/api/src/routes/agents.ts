import type { FastifyInstance } from "fastify";
import { prisma } from "@momken/database";
import { requireTenantPermission } from "../auth/tenant-context.js";
import {
  parseCreateAgentInput,
  parseCreateAgentVersionInput,
  parsePatchAgentInput,
} from "../agents/agent-input.js";

function isPrismaConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && ((error as { code?: unknown }).code === "P2002" ||
      (error as { code?: unknown }).code === "P2034");
}

function parseLimit(value: string | undefined): number {
  if (value === undefined) return 50;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 100 ? parsed : 0;
}

export async function registerAgentRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { limit?: string } }>("/", async (request, reply) => {
    const context = await requireTenantPermission(request, reply, "agents:read");
    if (!context) return;

    const limit = parseLimit(request.query.limit);
    if (limit === 0) return reply.code(400).send({ error: "INVALID_LIMIT" });

    const rows = await prisma.agent.findMany({
      where: { tenantId: context.tenantId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: {
        versions: {
          orderBy: { version: "desc" },
          take: 1,
          select: { id: true, version: true, model: true, createdAt: true },
        },
      },
    });

    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map(({ versions, ...agent }) => ({
      ...agent,
      latestVersion: versions[0] ?? null,
    }));

    return { items, hasMore };
  });

  app.post("/", async (request, reply) => {
    const context = await requireTenantPermission(request, reply, "agents:manage");
    if (!context) return;

    const input = parseCreateAgentInput(request.body);
    if (!input) return reply.code(400).send({ error: "INVALID_AGENT_INPUT" });

    const created = await prisma.$transaction(async (transaction) => {
      const agent = await transaction.agent.create({
        data: {
          tenantId: context.tenantId,
          name: input.name,
          description: input.description,
          status: "DRAFT",
        },
      });
      const version = await transaction.agentVersion.create({
        data: {
          tenantId: context.tenantId,
          agentId: agent.id,
          version: 1,
          systemPrompt: input.systemPrompt,
          model: input.model,
          allowedToolIds: input.allowedToolIds,
        },
      });
      return { agent, version };
    });

    return reply.code(201).send(created);
  });

  app.get<{ Params: { agentId: string } }>("/:agentId", async (request, reply) => {
    const context = await requireTenantPermission(request, reply, "agents:read");
    if (!context) return;

    const agent = await prisma.agent.findFirst({
      where: { id: request.params.agentId, tenantId: context.tenantId },
      include: { versions: { orderBy: { version: "desc" } } },
    });
    if (!agent) return reply.code(404).send({ error: "AGENT_NOT_FOUND" });
    return agent;
  });

  app.patch<{ Params: { agentId: string } }>("/:agentId", async (request, reply) => {
    const context = await requireTenantPermission(request, reply, "agents:manage");
    if (!context) return;

    const input = parsePatchAgentInput(request.body);
    if (!input || request.params.agentId.length > 80) {
      return reply.code(400).send({ error: "INVALID_AGENT_INPUT" });
    }

    const updated = await prisma.agent.updateMany({
      where: { id: request.params.agentId, tenantId: context.tenantId },
      data: input,
    });
    if (updated.count === 0) return reply.code(404).send({ error: "AGENT_NOT_FOUND" });

    return prisma.agent.findFirst({
      where: { id: request.params.agentId, tenantId: context.tenantId },
    });
  });

  app.get<{ Params: { agentId: string } }>("/:agentId/versions", async (request, reply) => {
    const context = await requireTenantPermission(request, reply, "agents:read");
    if (!context) return;

    const agent = await prisma.agent.findFirst({
      where: { id: request.params.agentId, tenantId: context.tenantId },
      select: { id: true },
    });
    if (!agent) return reply.code(404).send({ error: "AGENT_NOT_FOUND" });

    const versions = await prisma.agentVersion.findMany({
      where: { tenantId: context.tenantId, agentId: agent.id },
      orderBy: { version: "desc" },
    });
    return { items: versions };
  });

  app.post<{ Params: { agentId: string } }>("/:agentId/versions", async (request, reply) => {
    const context = await requireTenantPermission(request, reply, "agents:manage");
    if (!context) return;

    const input = parseCreateAgentVersionInput(request.body);
    if (!input || request.params.agentId.length > 80) {
      return reply.code(400).send({ error: "INVALID_AGENT_VERSION_INPUT" });
    }

    try {
      const version = await prisma.$transaction(async (transaction) => {
        const agent = await transaction.agent.findFirst({
          where: { id: request.params.agentId, tenantId: context.tenantId },
          select: { id: true },
        });
        if (!agent) return null;

        const latest = await transaction.agentVersion.findFirst({
          where: { tenantId: context.tenantId, agentId: agent.id },
          orderBy: { version: "desc" },
          select: { version: true },
        });

        return transaction.agentVersion.create({
          data: {
            tenantId: context.tenantId,
            agentId: agent.id,
            version: (latest?.version ?? 0) + 1,
            systemPrompt: input.systemPrompt,
            model: input.model,
            allowedToolIds: input.allowedToolIds,
          },
        });
      }, { isolationLevel: "Serializable" });

      if (!version) return reply.code(404).send({ error: "AGENT_NOT_FOUND" });
      return reply.code(201).send(version);
    } catch (error) {
      if (isPrismaConflict(error)) {
        return reply.code(409).send({ error: "AGENT_VERSION_CONFLICT" });
      }
      throw error;
    }
  });
}
