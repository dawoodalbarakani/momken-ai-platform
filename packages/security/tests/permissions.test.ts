import { strict as assert } from "node:assert";
import { test } from "node:test";
import { assertPermission, hasPermission } from "../src/index.js";

test("owner has all tenant permissions", () => {
  assert.equal(hasPermission("OWNER", "billing:read"), true);
  assert.equal(hasPermission("OWNER", "tenant:manage"), true);
});

test("viewer is read-only", () => {
  assert.equal(hasPermission("VIEWER", "agents:read"), true);
  assert.equal(hasPermission("VIEWER", "agents:manage"), false);
  assert.equal(hasPermission("VIEWER", "tools:execute"), false);
});

test("member cannot manage tenant or membership", () => {
  assert.equal(hasPermission("MEMBER", "tenant:manage"), false);
  assert.equal(hasPermission("MEMBER", "members:manage"), false);
});

test("assertPermission rejects forbidden actions", () => {
  assert.throws(() => assertPermission("VIEWER", "agents:manage"), {
    message: "PERMISSION_DENIED",
  });
});
