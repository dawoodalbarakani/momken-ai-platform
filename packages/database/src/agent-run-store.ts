import type { AgentEventSink, AgentRuntimeEvent } from "@momken/agent-runtime";
import {
  ALLOWED_AGENT_RUN_TRANSITIONS,
  type AgentApprovalStatus,
  type AgentRunStore,
  type AppendAgentRunMessageInput,
  type CreateAgentApprovalInput,
  type CreateAgentRunInput,
  type DecideAgentApprovalInput,
  type TransitionAgentRunInput,
} from "@momken/agent-runtime";
import { Prisma, PrismaClient } from "@prisma/client";

function toInputJson(value: Readonly<Record<string, unknown>>): Prisma.InputJsonValue {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new Error("INVALID_JSON_PAYLOAD");
  }
  if (serialized === undefined) throw new Error("INVALID_JSON_PAYLOAD");
  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

const terminalStatuses = new Set(["SUCCEEDED", "FAILED", "CANCELLED"]);

export class PrismaAgentRunStore implements AgentRunStore {
  constructor(private readonly client: PrismaClient) {}

  async createRun(input: CreateAgentRunInput) {
    const version = await this.client.agentVersion.findFirst({
      where: {
        id: input.agentVersionId,
        tenantId: input.tenantId,
        agent: { status: "ACTIVE" },
      },
      select: { id: true, agentId: true },
    });
    if (!version) throw new Error("AGENT_VERSION_NOT_AVAILABLE");

    return this.client.agentRun.create({
      data: {
        tenantId: input.tenantId,
        agentId: version.agentId,
        agentVersionId: version.id,
        actorId: input.actorId,
        input: input.input,
        correlationId: input.correlationId,
      },
    });
  }

  async getRun(tenantId: string, runId: string) {
    return this.client.agentRun.findFirst({ where: { tenantId, id: runId } });
  }

  async transitionRun(input: TransitionAgentRunInput): Promise<boolean> {
    if (
      input.fromStatuses.length === 0 ||
      !input.fromStatuses.every((status) =>
        ALLOWED_AGENT_RUN_TRANSITIONS[status].includes(input.toStatus),
      )
    ) {
      throw new Error("INVALID_AGENT_RUN_TRANSITION");
    }

    const now = new Date();
    const updated = await this.client.agentRun.updateMany({
      where: {
        tenantId: input.tenantId,
        id: input.runId,
        status: { in: [...input.fromStatuses] },
      },
      data: {
        status: input.toStatus,
        ...(input.toStatus === "RUNNING" ? { startedAt: now } : {}),
        ...(terminalStatuses.has(input.toStatus) ? { completedAt: now } : {}),
        ...(input.output === undefined ? {} : { output: input.output }),
        ...(input.errorCode === undefined ? {} : { errorCode: input.errorCode }),
        ...(input.errorMessage === undefined ? {} : { errorMessage: input.errorMessage }),
      },
    });
    return updated.count === 1;
  }

  async appendMessage(input: AppendAgentRunMessageInput): Promise<void> {
    await this.client.agentRunMessage.create({
      data: {
        tenantId: input.tenantId,
        runId: input.runId,
        sequence: input.sequence,
        role: input.role,
        content: input.content,
        ...(input.toolCallId === undefined ? {} : { toolCallId: input.toolCallId }),
        ...(input.toolName === undefined ? {} : { toolName: input.toolName }),
        ...(input.metadata === undefined ? {} : { metadata: toInputJson(input.metadata) }),
      },
    });
  }

  async createApproval(input: CreateAgentApprovalInput): Promise<void> {
    await this.client.agentApproval.create({
      data: {
        tenantId: input.tenantId,
        runId: input.runId,
        toolCallId: input.toolCallId,
        toolId: input.toolId,
        arguments: toInputJson(input.arguments),
        reason: input.reason,
      },
    });
  }

  async decideApproval(input: DecideAgentApprovalInput): Promise<boolean> {
    const updated = await this.client.agentApproval.updateMany({
      where: {
        tenantId: input.tenantId,
        runId: input.runId,
        id: input.approvalId,
        status: "PENDING",
      },
      data: {
        status: input.decision as AgentApprovalStatus,
        decidedAt: new Date(),
        decidedByUserId: input.decidedByUserId,
      },
    });
    return updated.count === 1;
  }

  async listMessages(tenantId: string, runId: string) {
    return this.client.agentRunMessage.findMany({
      where: { tenantId, runId },
      orderBy: { sequence: "asc" },
    });
  }

  async listApprovals(tenantId: string, runId: string) {
    return this.client.agentApproval.findMany({
      where: { tenantId, runId },
      orderBy: { requestedAt: "asc" },
    });
  }

  async listEvents(tenantId: string, runId: string): Promise<readonly AgentRuntimeEvent[]> {
    const events = await this.client.agentRunEvent.findMany({
      where: { tenantId, runId },
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
    });
    return events.map((event) => ({
      type: event.eventType as AgentRuntimeEvent["type"],
      tenantId: event.tenantId,
      runId: event.runId,
      correlationId: event.correlationId,
      occurredAt: event.occurredAt.toISOString(),
      data: event.payload as Readonly<Record<string, unknown>>,
    }));
  }
}

export class PrismaAgentRunEventSink implements AgentEventSink {
  constructor(private readonly client: PrismaClient) {}

  async publish(event: AgentRuntimeEvent): Promise<void> {
    await this.client.$transaction(async (transaction) => {
      const stored = await transaction.agentRunEvent.create({
        data: {
          tenantId: event.tenantId,
          runId: event.runId,
          correlationId: event.correlationId,
          eventType: event.type,
          payload: toInputJson(event.data),
          occurredAt: new Date(event.occurredAt),
        },
        select: { id: true },
      });
      await transaction.outboxEvent.create({
        data: { tenantId: event.tenantId, eventId: stored.id },
      });
    });
  }
}
