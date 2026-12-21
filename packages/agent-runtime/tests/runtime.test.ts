import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  AgentRuntime,
  type AgentEventSink,
  type AgentExecutionContext,
  type AgentExecutionInput,
  type AgentRuntimeEvent,
  type ModelProvider,
  type ToolExecutor,
  type ToolPolicy,
} from "../src/index.js";

const context: AgentExecutionContext = {
  tenantId: "tenant-a",
  actorId: "user-a",
  agentId: "agent-a",
  agentVersionId: "version-a",
  runId: "run-a",
  correlationId: "correlation-a",
  environment: "development",
};

const input: AgentExecutionInput = {
  agent: {
    id: "agent-a",
    tenantId: "tenant-a",
    name: "Support agent",
    systemPrompt: "Be helpful and use tools only when needed.",
    status: "active",
  },
  version: {
    id: "version-a",
    agentId: "agent-a",
    version: 1,
    model: "test-model",
    allowedToolIds: ["crm.lookup"],
  },
  context,
  input: "Find the customer",
  availableTools: [
    {
      id: "crm.lookup",
      name: "CRM lookup",
      description: "Look up a customer",
      inputSchema: { type: "object" },
    },
  ],
};

class RecordingEvents implements AgentEventSink {
  readonly events: AgentRuntimeEvent[] = [];
  async publish(event: AgentRuntimeEvent): Promise<void> {
    this.events.push(event);
  }
}

function makeRuntime(options: {
  complete: ModelProvider["complete"];
  authorize?: ToolPolicy["authorize"];
  execute?: ToolExecutor["execute"];
  maxSteps?: number;
}) {
  const events = new RecordingEvents();
  let executed = 0;
  const runtime = new AgentRuntime({
    model: { complete: options.complete },
    policy: {
      authorize: options.authorize ?? (async () => ({ outcome: "allow" })),
    },
    tools: {
      execute: async (request) => {
        executed += 1;
        return options.execute ? options.execute(request) : { ok: true };
      },
    },
    events,
    ...(options.maxSteps === undefined ? {} : { maxSteps: options.maxSteps }),
  });
  return { runtime, events, getExecuted: () => executed };
}

test("returns a model final response without invoking tools", async () => {
  const { runtime, events, getExecuted } = makeRuntime({
    complete: async () => ({ content: "Hello." }),
  });

  const result = await runtime.execute(input);

  assert.deepEqual(result, {
    status: "succeeded",
    runId: "run-a",
    output: "Hello.",
    steps: 1,
  });
  assert.equal(getExecuted(), 0);
  assert.equal(events.events.at(-1)?.type, "agent.run.succeeded");
});

test("executes an allowed tool and returns the next model response", async () => {
  let calls = 0;
  const { runtime, getExecuted } = makeRuntime({
    complete: async () => {
      calls += 1;
      return calls === 1
        ? {
            toolCalls: [
              {
                id: "call-1",
                toolId: "crm.lookup",
                arguments: { email: "customer@example.test" },
              },
            ],
          }
        : { content: "Customer found." };
    },
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "succeeded");
  if (result.status === "succeeded") assert.equal(result.output, "Customer found.");
  assert.equal(getExecuted(), 1);
});

test("does not execute a tool when policy denies it", async () => {
  let calls = 0;
  const { runtime, getExecuted } = makeRuntime({
    complete: async ({ messages }) => {
      calls += 1;
      if (calls === 1) return {
        toolCalls: [{ id: "call-1", toolId: "crm.lookup", arguments: {} }],
      };
      assert.match(messages.at(-1)?.content ?? "", /not permitted/i);
      return { content: "I cannot access that record." };
    },
    authorize: async () => ({ outcome: "deny", reason: "Action is not permitted." }),
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "succeeded");
  assert.equal(getExecuted(), 0);
});

test("pauses before executing a tool that requires approval", async () => {
  const { runtime, getExecuted, events } = makeRuntime({
    complete: async () => ({
      toolCalls: [{ id: "call-approval", toolId: "crm.lookup", arguments: { id: "42" } }],
    }),
    authorize: async () => ({
      outcome: "approval_required",
      reason: "A user must approve this action.",
    }),
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "waiting_for_approval");
  assert.equal(getExecuted(), 0);
  assert.equal(events.events.at(-1)?.type, "agent.tool.approval_required");
  if (result.status === "waiting_for_approval") {
    assert.equal(result.pendingApproval.toolCallId, "call-approval");
  }
});

test("rejects a cross-tenant execution context before calling the model", async () => {
  let modelCalled = false;
  const { runtime, getExecuted } = makeRuntime({
    complete: async () => {
      modelCalled = true;
      return { content: "Should not run." };
    },
  });

  const result = await runtime.execute({
    ...input,
    context: { ...context, tenantId: "tenant-b" },
  });

  assert.equal(result.status, "failed");
  assert.equal(modelCalled, false);
  assert.equal(getExecuted(), 0);
});

test("fails closed when the model exceeds the configured step limit", async () => {
  const { runtime } = makeRuntime({
    maxSteps: 2,
    complete: async () => ({
      toolCalls: [{ id: "call-loop", toolId: "crm.lookup", arguments: {} }],
    }),
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "failed");
  if (result.status === "failed") assert.equal(result.error.code, "MAX_STEPS_EXCEEDED");
});

test("rejects parallel tool calls before any side effect can occur", async () => {
  const { runtime, getExecuted } = makeRuntime({
    complete: async () => ({
      toolCalls: [
        { id: "call-1", toolId: "crm.lookup", arguments: {} },
        { id: "call-2", toolId: "crm.lookup", arguments: {} },
      ],
    }),
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "failed");
  if (result.status === "failed") {
    assert.equal(result.error.code, "PARALLEL_TOOL_CALLS_NOT_SUPPORTED");
  }
  assert.equal(getExecuted(), 0);
});


test("persists messages in deterministic sequence when a store is configured", async () => {
  const saved: Array<{ sequence: number; role: string; content: string }> = [];
  const events = new RecordingEvents();
  const runtime = new AgentRuntime({
    model: { complete: async () => ({ content: "Persisted answer." }) },
    policy: { authorize: async () => ({ outcome: "allow" }) },
    tools: { execute: async () => ({}) },
    events,
    persistence: {
      appendMessage: async (message) => {
        saved.push({ sequence: message.sequence, role: message.role, content: message.content });
      },
      createApproval: async () => {},
    },
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "succeeded");
  assert.deepEqual(saved, [
    { sequence: 1, role: "USER", content: "Find the customer" },
    { sequence: 2, role: "ASSISTANT", content: "Persisted answer." },
  ]);
});

test("persists approval requests before returning a waiting state", async () => {
  const approvals: Array<{ toolCallId: string; toolId: string }> = [];
  const events = new RecordingEvents();
  const runtime = new AgentRuntime({
    model: {
      complete: async () => ({
        toolCalls: [{ id: "approval-call", toolId: "crm.lookup", arguments: { customerId: "42" } }],
      }),
    },
    policy: {
      authorize: async () => ({ outcome: "approval_required", reason: "Review required." }),
    },
    tools: { execute: async () => ({ shouldNotRun: true }) },
    events,
    persistence: {
      appendMessage: async () => {},
      createApproval: async (approval) => {
        approvals.push({ toolCallId: approval.toolCallId, toolId: approval.toolId });
      },
    },
  });

  const result = await runtime.execute(input);

  assert.equal(result.status, "waiting_for_approval");
  assert.deepEqual(approvals, [{ toolCallId: "approval-call", toolId: "crm.lookup" }]);
});


test("execution service persists running and successful terminal states", async () => {
  const { AgentRunExecutionService } = await import("../src/execution-service.js");
  const transitions: Array<{ fromStatuses: readonly string[]; toStatus: string; output?: string }> = [];
  const run = {
    id: "persistent-run",
    tenantId: "tenant-a",
    agentId: "agent-a",
    agentVersionId: "version-a",
    actorId: "user-a",
    status: "QUEUED" as const,
    input: "Find the customer",
    output: null,
    errorCode: null,
    errorMessage: null,
    correlationId: "correlation-persisted",
    startedAt: null,
    completedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  const store = {
    createRun: async () => run,
    transitionRun: async (transition: { fromStatuses: readonly string[]; toStatus: string; output?: string }) => {
      transitions.push(transition);
      return true;
    },
    getRun: async () => run,
    appendMessage: async () => {},
    createApproval: async () => {},
    decideApproval: async () => true,
    listMessages: async () => [],
    listApprovals: async () => [],
    listEvents: async () => [],
  };
  const events = new RecordingEvents();
  const runtime = new AgentRuntime({
    model: { complete: async () => ({ content: "Customer found." }) },
    policy: { authorize: async () => ({ outcome: "allow" }) },
    tools: { execute: async () => ({}) },
    events,
  });
  const service = new AgentRunExecutionService(runtime, store);

  const result = await service.execute({
    tenantId: "tenant-a",
    actorId: "user-a",
    environment: "development",
    agent: input.agent,
    version: input.version,
    input: input.input,
    availableTools: input.availableTools,
  });

  assert.equal(result.status, "succeeded");
  assert.deepEqual(transitions.map((item) => item.toStatus), ["RUNNING", "SUCCEEDED"]);
  assert.equal(transitions[1]?.output, "Customer found.");
});

test("execution service rejects cross-tenant input before creating a run", async () => {
  const { AgentRunExecutionService } = await import("../src/execution-service.js");
  let createCalls = 0;
  const store = {
    createRun: async () => {
      createCalls += 1;
      throw new Error("must not be called");
    },
  } as unknown as import("../src/persistence.js").AgentRunStore;
  const events = new RecordingEvents();
  const runtime = new AgentRuntime({
    model: { complete: async () => ({ content: "unused" }) },
    policy: { authorize: async () => ({ outcome: "allow" }) },
    tools: { execute: async () => ({}) },
    events,
  });
  const service = new AgentRunExecutionService(runtime, store);

  await assert.rejects(
    service.execute({
      tenantId: "tenant-b",
      actorId: "user-a",
      environment: "development",
      agent: input.agent,
      version: input.version,
      input: input.input,
      availableTools: input.availableTools,
    }),
    /INVALID_AGENT_EXECUTION_REQUEST/,
  );
  assert.equal(createCalls, 0);
});
