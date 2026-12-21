import { randomUUID } from "node:crypto";
import type {
  AgentDefinition,
  AgentExecutionResult,
  AgentRuntime,
  AgentToolDescriptor,
  AgentVersion,
} from "./index.js";
import type { AgentRunStore } from "./persistence.js";

export interface ExecuteAgentRunInput {
  readonly tenantId: string;
  readonly actorId: string;
  readonly environment: "development" | "staging" | "production";
  readonly agent: AgentDefinition;
  readonly version: AgentVersion;
  readonly input: string;
  readonly availableTools: readonly AgentToolDescriptor[];
  readonly correlationId?: string;
}

/**
 * Coordinates durable run state around the provider-agnostic execution loop.
 * A worker can call this service after claiming a queued run.
 */
export class AgentRunExecutionService {
  constructor(
    private readonly runtime: AgentRuntime,
    private readonly runs: AgentRunStore,
  ) {}

  async execute(input: ExecuteAgentRunInput): Promise<AgentExecutionResult> {
    if (
      input.agent.status !== "active" ||
      input.agent.tenantId !== input.tenantId ||
      input.version.agentId !== input.agent.id
    ) {
      throw new Error("INVALID_AGENT_EXECUTION_REQUEST");
    }

    const run = await this.runs.createRun({
      tenantId: input.tenantId,
      agentVersionId: input.version.id,
      actorId: input.actorId,
      input: input.input,
      correlationId: input.correlationId ?? randomUUID(),
    });

    const started = await this.runs.transitionRun({
      tenantId: input.tenantId,
      runId: run.id,
      fromStatuses: ["QUEUED"],
      toStatus: "RUNNING",
    });
    if (!started) throw new Error("AGENT_RUN_STATE_CONFLICT");

    const context = {
      tenantId: input.tenantId,
      actorId: input.actorId,
      agentId: input.agent.id,
      agentVersionId: input.version.id,
      runId: run.id,
      correlationId: run.correlationId,
      environment: input.environment,
    } as const;

    let result: AgentExecutionResult;
    try {
      result = await this.runtime.execute({
        agent: input.agent,
        version: input.version,
        context,
        input: input.input,
        availableTools: input.availableTools,
      });
    } catch {
      await this.runs.transitionRun({
        tenantId: input.tenantId,
        runId: run.id,
        fromStatuses: ["RUNNING"],
        toStatus: "FAILED",
        errorCode: "RUNTIME_ERROR",
        errorMessage: "The agent runtime stopped unexpectedly.",
      });
      throw new Error("AGENT_RUN_EXECUTION_FAILED");
    }

    const transition = result.status === "succeeded"
      ? {
          fromStatuses: ["RUNNING"] as const,
          toStatus: "SUCCEEDED" as const,
          output: result.output,
        }
      : result.status === "waiting_for_approval"
        ? {
            fromStatuses: ["RUNNING"] as const,
            toStatus: "WAITING_FOR_APPROVAL" as const,
          }
        : {
            fromStatuses: ["RUNNING"] as const,
            toStatus: "FAILED" as const,
            errorCode: result.error.code,
            errorMessage: result.error.message,
          };

    const persisted = await this.runs.transitionRun({
      tenantId: input.tenantId,
      runId: run.id,
      ...transition,
    });
    if (!persisted) throw new Error("AGENT_RUN_STATE_CONFLICT");

    return result;
  }
}
