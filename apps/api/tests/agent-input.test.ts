import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCreateAgentInput,
  parseCreateAgentVersionInput,
  parsePatchAgentInput,
} from "../src/agents/agent-input.js";

test("agent creation accepts a valid version-one configuration", () => {
  const parsed = parseCreateAgentInput({
    name: "Support Agent",
    description: "Answers customer questions",
    systemPrompt: "You are a helpful support assistant.",
    model: "provider/model",
    allowedToolIds: ["crm.lookup", "tickets.create"],
  });

  assert.ok(parsed);
  assert.equal(parsed.name, "Support Agent");
  assert.equal(parsed.allowedToolIds.length, 2);
});

test("tenant identifiers supplied by a client are rejected", () => {
  const parsed = parseCreateAgentInput({
    tenantId: "another-tenant",
    name: "Agent",
    systemPrompt: "Prompt",
    model: "model",
  });
  assert.equal(parsed, null);
});

test("invalid and duplicate tool identifiers are rejected", () => {
  assert.equal(parseCreateAgentVersionInput({
    systemPrompt: "Prompt",
    model: "model",
    allowedToolIds: ["crm.lookup", "crm.lookup"],
  }), null);
  assert.equal(parseCreateAgentVersionInput({
    systemPrompt: "Prompt",
    model: "model",
    allowedToolIds: [" "],
  }), null);
});

test("prompt and model length limits are enforced", () => {
  assert.equal(parseCreateAgentVersionInput({
    systemPrompt: "x".repeat(12_001),
    model: "model",
  }), null);
  assert.equal(parseCreateAgentVersionInput({
    systemPrompt: "Prompt",
    model: "m".repeat(121),
  }), null);
});

test("agent patch only permits mutable metadata and lifecycle status", () => {
  assert.deepEqual(parsePatchAgentInput({ name: "Renamed", status: "ACTIVE" }), {
    name: "Renamed",
    status: "ACTIVE",
  });
  assert.equal(parsePatchAgentInput({ systemPrompt: "mutate a published version" }), null);
  assert.equal(parsePatchAgentInput({ tenantId: "other-tenant" }), null);
});

test("agent description can be cleared explicitly", () => {
  assert.deepEqual(parsePatchAgentInput({ description: null }), { description: null });
});
