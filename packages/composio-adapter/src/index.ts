import type {
  IntegrationProvider,
  ToolDefinition,
  ToolExecutionRequest,
  ToolExecutionResult,
} from "@momken/integrations-core";

/**
 * Composio is an optional provider. Momken owns authorization and must
 * authorize every request before this adapter is invoked.
 *
 * The concrete SDK mapping is intentionally isolated here so SDK upgrades
 * cannot leak provider-specific types into Momken domain packages.
 */
export class ComposioIntegrationProvider implements IntegrationProvider {
  readonly kind = "composio" as const;

  constructor(
    private readonly client: unknown,
  ) {}

  async discoverTools(_input: {
    readonly tenantId: string;
    readonly actorId: string;
  }): Promise<readonly ToolDefinition[]> {
    // TODO: map Composio session/tool discovery into Momken ToolDefinition.
    void this.client;
    throw new Error("Composio tool discovery is not implemented yet.");
  }

  async execute(
    _request: ToolExecutionRequest,
  ): Promise<ToolExecutionResult> {
    // TODO: map a policy-approved request to the current Composio SDK API.
    throw new Error("Composio tool execution is not implemented yet.");
  }
}
