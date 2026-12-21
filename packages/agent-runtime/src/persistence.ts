import type { AgentRuntimeEvent } from "./index.js";

export type AgentRunStatus =
  | "QUEUED"
  | "RUNNING"
  | "WAITING_FOR_APPROVAL"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export type AgentRunMessageRole = "USER" | "ASSISTANT" | "TOOL";
export type AgentApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";

export interface CreateAgentRunInput {
  readonly tenantId: string;
  readonly agentVersionId: string;
  readonly actorId: string;
  readonly input: string;
  readonly correlationId: string;
}

export interface AgentRunRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly agentId: string;
  readonly agentVersionId: string;
  readonly actorId: string;
  readonly status: AgentRunStatus;
  readonly input: string;
  readonly output: string | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly correlationId: string;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface TransitionAgentRunInput {
  readonly tenantId: string;
  readonly runId: string;
  readonly fromStatuses: readonly AgentRunStatus[];
  readonly toStatus: AgentRunStatus;
  readonly output?: string;
  readonly errorCode?: string;
  readonly errorMessage?: string;
}

export interface AppendAgentRunMessageInput {
  readonly tenantId: string;
  readonly runId: string;
  readonly sequence: number;
  readonly role: AgentRunMessageRole;
  readonly content: string;
  readonly toolCallId?: string;
  readonly toolName?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface CreateAgentApprovalInput {
  readonly tenantId: string;
  readonly runId: string;
  readonly toolCallId: string;
  readonly toolId: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly reason: string;
}

export interface DecideAgentApprovalInput {
  readonly tenantId: string;
  readonly runId: string;
  readonly approvalId: string;
  readonly decision: "APPROVED" | "REJECTED";
  readonly decidedByUserId: string;
}

export interface AgentRunPersistence {
  appendMessage(input: AppendAgentRunMessageInput): Promise<void>;
  createApproval(input: CreateAgentApprovalInput): Promise<void>;
}

export interface AgentRunStore extends AgentRunPersistence {
  createRun(input: CreateAgentRunInput): Promise<AgentRunRecord>;
  getRun(tenantId: string, runId: string): Promise<AgentRunRecord | null>;
  transitionRun(input: TransitionAgentRunInput): Promise<boolean>;
  decideApproval(input: DecideAgentApprovalInput): Promise<boolean>;
  listMessages(tenantId: string, runId: string): Promise<readonly unknown[]>;
  listApprovals(tenantId: string, runId: string): Promise<readonly unknown[]>;
  listEvents(tenantId: string, runId: string): Promise<readonly AgentRuntimeEvent[]>;
}

export const ALLOWED_AGENT_RUN_TRANSITIONS: Readonly<Record<AgentRunStatus, readonly AgentRunStatus[]>> = {
  QUEUED: ["RUNNING", "CANCELLED", "FAILED"],
  RUNNING: ["WAITING_FOR_APPROVAL", "SUCCEEDED", "FAILED", "CANCELLED"],
  WAITING_FOR_APPROVAL: ["QUEUED", "CANCELLED", "FAILED"],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
};
