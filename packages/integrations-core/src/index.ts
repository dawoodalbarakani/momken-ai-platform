export type IntegrationProviderKind = "composio" | "mcp" | "custom";

export interface ToolParameter {
  readonly name: string;
  readonly description?: string;
  readonly required: boolean;
  readonly schema: Readonly<Record<string, unknown>>;
}

export interface ToolDefinition {
  readonly id: string;
  readonly provider: IntegrationProviderKind;
  readonly providerToolId: string;
  readonly name: string;
  readonly description: string;
  readonly parameters: readonly ToolParameter[];
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface ToolExecutionContext {
  readonly tenantId: string;
  readonly actorId: string;
  readonly agentId: string;
  readonly environment: "development" | "staging" | "production";
  readonly correlationId: string;
}

export interface ToolExecutionRequest {
  readonly toolId: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly context: ToolExecutionContext;
  readonly idempotencyKey?: string;
}

export interface ToolExecutionResult {
  readonly executionId: string;
  readonly status: "succeeded" | "failed" | "pending";
  readonly output?: unknown;
  readonly error?: {
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
  };
}

export interface IntegrationProvider {
  readonly kind: IntegrationProviderKind;
  discoverTools(input: {
    readonly tenantId: string;
    readonly actorId: string;
  }): Promise<readonly ToolDefinition[]>;
  execute(request: ToolExecutionRequest): Promise<ToolExecutionResult>;
}
