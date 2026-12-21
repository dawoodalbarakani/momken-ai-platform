export type AgentStatus = "draft" | "active" | "archived";

export * from "./persistence.js";
export * from "./execution-service.js";
import type { AgentRunPersistence } from "./persistence.js";

export interface AgentDefinition {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly systemPrompt: string;
  readonly status: AgentStatus;
}

export interface AgentVersion {
  readonly id: string;
  readonly agentId: string;
  readonly version: number;
  readonly model: string;
  readonly allowedToolIds: readonly string[];
}

export interface AgentToolDescriptor {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
}

export interface AgentExecutionContext {
  readonly tenantId: string;
  readonly actorId: string;
  readonly agentId: string;
  readonly agentVersionId: string;
  readonly runId: string;
  readonly correlationId: string;
  readonly environment: "development" | "staging" | "production";
}

export interface ModelToolCall {
  readonly id: string;
  readonly toolId: string;
  readonly arguments: Readonly<Record<string, unknown>>;
}

export interface AgentMessage {
  readonly role: "user" | "assistant" | "tool";
  readonly content: string;
  readonly toolCallId?: string;
  readonly toolName?: string;
  readonly toolCalls?: readonly ModelToolCall[];
}

export interface ModelCompletion {
  readonly content?: string;
  readonly toolCalls?: readonly ModelToolCall[];
}

export interface ModelProvider {
  complete(input: {
    readonly model: string;
    readonly systemPrompt: string;
    readonly messages: readonly AgentMessage[];
    readonly tools: readonly AgentToolDescriptor[];
  }): Promise<ModelCompletion>;
}

export interface ToolExecutionInput {
  readonly toolId: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly context: AgentExecutionContext;
}

export interface ToolExecutor {
  execute(input: ToolExecutionInput): Promise<unknown>;
}

export type ToolPolicyDecision =
  | { readonly outcome: "allow" }
  | { readonly outcome: "deny"; readonly reason: string }
  | { readonly outcome: "approval_required"; readonly reason: string };

export interface ToolPolicy {
  authorize(input: ToolExecutionInput): Promise<ToolPolicyDecision>;
}

export interface AgentRuntimeEvent {
  readonly type:
    | "agent.run.started"
    | "agent.tool.denied"
    | "agent.tool.approval_required"
    | "agent.tool.succeeded"
    | "agent.tool.failed"
    | "agent.run.succeeded"
    | "agent.run.failed";
  readonly tenantId: string;
  readonly runId: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface AgentEventSink {
  publish(event: AgentRuntimeEvent): Promise<void>;
}

export interface AgentRuntimeDependencies {
  readonly model: ModelProvider;
  readonly tools: ToolExecutor;
  readonly policy: ToolPolicy;
  readonly events: AgentEventSink;
  readonly maxSteps?: number;
  readonly persistence?: AgentRunPersistence;
}

export type AgentExecutionResult =
  | {
      readonly status: "succeeded";
      readonly runId: string;
      readonly output: string;
      readonly steps: number;
    }
  | {
      readonly status: "waiting_for_approval";
      readonly runId: string;
      readonly steps: number;
      readonly pendingApproval: {
        readonly toolCallId: string;
        readonly toolId: string;
        readonly arguments: Readonly<Record<string, unknown>>;
        readonly reason: string;
      };
    }
  | {
      readonly status: "failed";
      readonly runId: string;
      readonly steps: number;
      readonly error: { readonly code: string; readonly message: string };
    };

export interface AgentExecutionInput {
  readonly agent: AgentDefinition;
  readonly version: AgentVersion;
  readonly context: AgentExecutionContext;
  readonly input: string;
  readonly availableTools: readonly AgentToolDescriptor[];
}

function serializeToolOutput(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? String(value) : serialized;
  } catch {
    return String(value);
  }
}

function createEvent(
  context: AgentExecutionContext,
  type: AgentRuntimeEvent["type"],
  data: Readonly<Record<string, unknown>>,
): AgentRuntimeEvent {
  return {
    type,
    tenantId: context.tenantId,
    runId: context.runId,
    correlationId: context.correlationId,
    occurredAt: new Date().toISOString(),
    data,
  };
}

/**
 * A provider-agnostic, policy-gated execution loop.
 *
 * Persistence, scheduling, retries, and approval resumption are deliberately
 * owned by higher-level application services rather than this in-memory core.
 */
export class AgentRuntime {
  private readonly maxSteps: number;

  constructor(private readonly dependencies: AgentRuntimeDependencies) {
    this.maxSteps = dependencies.maxSteps ?? 8;
    if (!Number.isInteger(this.maxSteps) || this.maxSteps < 1 || this.maxSteps > 32) {
      throw new Error("INVALID_MAX_STEPS");
    }
  }

  async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
    const { agent, version, context } = input;
    if (
      agent.status !== "active" ||
      agent.tenantId !== context.tenantId ||
      agent.id !== context.agentId ||
      version.agentId !== agent.id ||
      version.id !== context.agentVersionId
    ) {
      return {
        status: "failed",
        runId: context.runId,
        steps: 0,
        error: { code: "INVALID_EXECUTION_CONTEXT", message: "Agent execution context is invalid." },
      };
    }

    const messages: AgentMessage[] = [];
    let messageSequence = 1;
    const appendMessage = async (message: AgentMessage): Promise<void> => {
      messages.push(message);
      if (this.dependencies.persistence) {
        const role = message.role === "user" ? "USER" : message.role === "assistant" ? "ASSISTANT" : "TOOL";
        await this.dependencies.persistence.appendMessage({
          tenantId: context.tenantId,
          runId: context.runId,
          sequence: messageSequence,
          role,
          content: message.content,
          ...(message.toolCallId === undefined ? {} : { toolCallId: message.toolCallId }),
          ...(message.toolName === undefined ? {} : { toolName: message.toolName }),
          ...(message.toolCalls === undefined ? {} : { metadata: { toolCalls: message.toolCalls } }),
        });
      }
      messageSequence += 1;
    };

    await appendMessage({ role: "user", content: input.input });
    const availableTools = input.availableTools.filter((tool) =>
      version.allowedToolIds.includes(tool.id),
    );

    await this.dependencies.events.publish(
      createEvent(context, "agent.run.started", {
        agentId: agent.id,
        agentVersionId: version.id,
      }),
    );

    for (let step = 1; step <= this.maxSteps; step += 1) {
      let completion: ModelCompletion;
      try {
        completion = await this.dependencies.model.complete({
          model: version.model,
          systemPrompt: agent.systemPrompt,
          messages,
          tools: availableTools,
        });
      } catch {
        const error = {
          code: "MODEL_PROVIDER_ERROR",
          message: "The model provider could not complete the request.",
        };
        await this.dependencies.events.publish(
          createEvent(context, "agent.run.failed", { ...error, step }),
        );
        return { status: "failed", runId: context.runId, steps: step, error };
      }

      const toolCalls = completion.toolCalls ?? [];
      if (toolCalls.length === 0) {
        if (typeof completion.content !== "string") {
          const error = {
            code: "INVALID_MODEL_RESPONSE",
            message: "The model returned neither a final response nor a tool call.",
          };
          await this.dependencies.events.publish(
            createEvent(context, "agent.run.failed", { ...error, step }),
          );
          return { status: "failed", runId: context.runId, steps: step, error };
        }

        await appendMessage({ role: "assistant", content: completion.content });
        await this.dependencies.events.publish(
          createEvent(context, "agent.run.succeeded", { step }),
        );
        return {
          status: "succeeded",
          runId: context.runId,
          output: completion.content,
          steps: step,
        };
      }

      // Until approval resumption is persisted, execute one tool call per
      // model turn. This prevents partial side effects when a later call in
      // a parallel batch would require human approval.
      if (toolCalls.length > 1) {
        const error = {
          code: "PARALLEL_TOOL_CALLS_NOT_SUPPORTED",
          message: "The runtime currently accepts one tool call per model turn.",
        };
        await this.dependencies.events.publish(
          createEvent(context, "agent.run.failed", { ...error, step }),
        );
        return { status: "failed", runId: context.runId, steps: step, error };
      }

      await appendMessage({
        role: "assistant",
        content: completion.content ?? "",
        toolCalls,
      });

      for (const call of toolCalls) {
        const descriptor = availableTools.find((tool) => tool.id === call.toolId);
        const executionInput: ToolExecutionInput = {
          toolId: call.toolId,
          arguments: call.arguments,
          context,
        };

        if (!descriptor) {
          const reason = "Tool is not enabled for this agent version.";
          await this.dependencies.events.publish(
            createEvent(context, "agent.tool.denied", {
              toolId: call.toolId,
              toolCallId: call.id,
              reason,
            }),
          );
          await appendMessage({
            role: "tool",
            toolCallId: call.id,
            toolName: call.toolId,
            content: reason,
          });
          continue;
        }

        let decision: ToolPolicyDecision;
        try {
          decision = await this.dependencies.policy.authorize(executionInput);
        } catch {
          decision = {
            outcome: "deny",
            reason: "Tool authorization could not be verified.",
          };
        }

        if (decision.outcome === "deny") {
          await this.dependencies.events.publish(
            createEvent(context, "agent.tool.denied", {
              toolId: call.toolId,
              toolCallId: call.id,
              reason: decision.reason,
            }),
          );
          await appendMessage({
            role: "tool",
            toolCallId: call.id,
            toolName: descriptor.name,
            content: decision.reason,
          });
          continue;
        }

        if (decision.outcome === "approval_required") {
          await this.dependencies.persistence?.createApproval({
            tenantId: context.tenantId,
            runId: context.runId,
            toolCallId: call.id,
            toolId: call.toolId,
            arguments: call.arguments,
            reason: decision.reason,
          });
          await this.dependencies.events.publish(
            createEvent(context, "agent.tool.approval_required", {
              toolId: call.toolId,
              toolCallId: call.id,
              reason: decision.reason,
            }),
          );
          return {
            status: "waiting_for_approval",
            runId: context.runId,
            steps: step,
            pendingApproval: {
              toolCallId: call.id,
              toolId: call.toolId,
              arguments: call.arguments,
              reason: decision.reason,
            },
          };
        }

        try {
          const output = await this.dependencies.tools.execute(executionInput);
          await this.dependencies.events.publish(
            createEvent(context, "agent.tool.succeeded", {
              toolId: call.toolId,
              toolCallId: call.id,
            }),
          );
          await appendMessage({
            role: "tool",
            toolCallId: call.id,
            toolName: descriptor.name,
            content: serializeToolOutput(output),
          });
        } catch {
          const reason = "Tool execution failed.";
          await this.dependencies.events.publish(
            createEvent(context, "agent.tool.failed", {
              toolId: call.toolId,
              toolCallId: call.id,
              reason,
            }),
          );
          await appendMessage({
            role: "tool",
            toolCallId: call.id,
            toolName: descriptor.name,
            content: reason,
          });
        }
      }
    }

    const error = {
      code: "MAX_STEPS_EXCEEDED",
      message: "The agent exceeded its configured execution step limit.",
    };
    await this.dependencies.events.publish(
      createEvent(context, "agent.run.failed", { ...error, steps: this.maxSteps }),
    );
    return {
      status: "failed",
      runId: context.runId,
      steps: this.maxSteps,
      error,
    };
  }
}
