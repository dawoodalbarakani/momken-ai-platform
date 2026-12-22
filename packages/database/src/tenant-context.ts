export interface TenantContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly membershipId: string;
  readonly role: "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
}

export function assertTenantContext(
  context: TenantContext | null | undefined,
): asserts context is TenantContext {
  if (!context?.tenantId || !context.userId || !context.membershipId) {
    throw new Error("TENANT_CONTEXT_REQUIRED");
  }
}
