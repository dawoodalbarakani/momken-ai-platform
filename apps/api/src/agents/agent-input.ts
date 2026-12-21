export type AgentStatusInput = "DRAFT" | "ACTIVE" | "ARCHIVED";

export interface CreateAgentInput {
  readonly name: string;
  readonly description: string | null;
  readonly systemPrompt: string;
  readonly model: string;
  readonly allowedToolIds: string[];
}

export interface CreateAgentVersionInput {
  readonly systemPrompt: string;
  readonly model: string;
  readonly allowedToolIds: string[];
}

export interface PatchAgentInput {
  readonly name?: string;
  readonly description?: string | null;
  readonly status?: AgentStatusInput;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function parseDescription(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string" || value.length > 500) return undefined;
  return value.trim();
}

function parseVersionFields(value: Record<string, unknown>): CreateAgentVersionInput | null {
  const systemPrompt = value.systemPrompt;
  const model = value.model;
  const allowedToolIds = value.allowedToolIds ?? [];

  if (
    typeof systemPrompt !== "string" ||
    systemPrompt.trim().length === 0 ||
    systemPrompt.length > 12_000 ||
    typeof model !== "string" ||
    model.trim().length === 0 ||
    model.trim().length > 120 ||
    !Array.isArray(allowedToolIds) ||
    allowedToolIds.length > 100
  ) {
    return null;
  }

  const normalizedTools: string[] = [];
  for (const toolId of allowedToolIds) {
    if (typeof toolId !== "string" || toolId.trim().length === 0 || toolId.trim().length > 120) {
      return null;
    }
    normalizedTools.push(toolId.trim());
  }

  if (new Set(normalizedTools).size !== normalizedTools.length) return null;

  return {
    systemPrompt,
    model: model.trim(),
    allowedToolIds: normalizedTools,
  };
}

export function parseCreateAgentInput(value: unknown): CreateAgentInput | null {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    "name", "description", "systemPrompt", "model", "allowedToolIds",
  ])) return null;

  const name = value.name;
  const description = parseDescription(value.description);
  const version = parseVersionFields(value);

  if (
    typeof name !== "string" ||
    name.trim().length === 0 ||
    name.trim().length > 120 ||
    (value.description !== undefined && description === undefined) ||
    version === null
  ) return null;

  return {
    name: name.trim(),
    description: description ?? null,
    ...version,
  };
}

export function parseCreateAgentVersionInput(value: unknown): CreateAgentVersionInput | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ["systemPrompt", "model", "allowedToolIds"])) {
    return null;
  }
  return parseVersionFields(value);
}

export function parsePatchAgentInput(value: unknown): PatchAgentInput | null {
  if (!isRecord(value) || Object.keys(value).length === 0 ||
      !hasOnlyKeys(value, ["name", "description", "status"])) return null;

  const result: { name?: string; description?: string | null; status?: AgentStatusInput } = {};

  if (Object.hasOwn(value, "name")) {
    if (typeof value.name !== "string" || value.name.trim().length === 0 ||
        value.name.trim().length > 120) return null;
    result.name = value.name.trim();
  }

  if (Object.hasOwn(value, "description")) {
    const description = parseDescription(value.description);
    if (description === undefined) return null;
    result.description = description;
  }

  if (Object.hasOwn(value, "status")) {
    if (value.status !== "DRAFT" && value.status !== "ACTIVE" && value.status !== "ARCHIVED") {
      return null;
    }
    result.status = value.status;
  }

  return result;
}
