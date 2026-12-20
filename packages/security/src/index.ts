export type TenantRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export type Permission =
  | "tenant:read"
  | "tenant:manage"
  | "members:read"
  | "members:manage"
  | "agents:read"
  | "agents:manage"
  | "tools:execute"
  | "billing:read"
  | "audit:read";

const ROLE_PERMISSIONS: Readonly<Record<TenantRole, ReadonlySet<Permission>>> = {
  OWNER: new Set([
    "tenant:read", "tenant:manage", "members:read", "members:manage",
    "agents:read", "agents:manage", "tools:execute", "billing:read", "audit:read",
  ]),
  ADMIN: new Set([
    "tenant:read", "members:read", "members:manage", "agents:read",
    "agents:manage", "tools:execute", "audit:read",
  ]),
  MEMBER: new Set(["tenant:read", "agents:read", "tools:execute"]),
  VIEWER: new Set(["tenant:read", "agents:read"]),
};

export function hasPermission(role: TenantRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function assertPermission(role: TenantRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new Error("PERMISSION_DENIED");
  }
}
