import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "@momken/database";
import { hasPermission, type Permission, type TenantRole } from "@momken/security";

const SESSION_COOKIE = "momken_session";

export interface TenantRequestContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly role: TenantRole;
}

/**
 * Resolves tenant context only from the authenticated server-side session.
 * Client-supplied tenant identifiers are never used for authorization.
 */
export async function requireTenantPermission(
  request: FastifyRequest,
  reply: FastifyReply,
  permission: Permission,
): Promise<TenantRequestContext | null> {
  const token = request.cookies?.[SESSION_COOKIE];
  if (!token) {
    reply.code(401).send({ error: "UNAUTHENTICATED" });
    return null;
  }

  const session = await prisma.authSession.findFirst({
    where: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { isActive: true },
      tenant: { status: "ACTIVE" },
    },
    select: { userId: true, tenantId: true },
  });

  if (!session) {
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    reply.code(401).send({ error: "UNAUTHENTICATED" });
    return null;
  }

  const membership = await prisma.membership.findUnique({
    where: {
      tenantId_userId: {
        tenantId: session.tenantId,
        userId: session.userId,
      },
    },
    select: { role: true },
  });

  if (!membership) {
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    reply.code(401).send({ error: "UNAUTHENTICATED" });
    return null;
  }

  const role = membership.role as TenantRole;
  if (!hasPermission(role, permission)) {
    reply.code(403).send({ error: "PERMISSION_DENIED" });
    return null;
  }

  return { tenantId: session.tenantId, userId: session.userId, role };
}
