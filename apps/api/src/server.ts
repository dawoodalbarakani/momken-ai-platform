import { createHash, randomBytes } from "node:crypto";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import bcrypt from "bcryptjs";
import { prisma } from "@momken/database";
import { registerAgentRoutes } from "./routes/agents.js";

const trustedProxySetting = process.env.TRUST_PROXY?.trim();
const trustProxy = !trustedProxySetting || trustedProxySetting === "false"
  ? false
  : trustedProxySetting === "true"
    ? true
    : trustedProxySetting.split(",").map((entry) => entry.trim()).filter(Boolean);

const SESSION_COOKIE = "momken_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? "info" },
  trustProxy,
  ignoreTrailingSlash: true,
  bodyLimit: 64 * 1024,
});

await app.register(cookie);
await app.register(rateLimit, {
  global: true,
  max: 120,
  timeWindow: "1 minute",
});

await app.register(registerAgentRoutes, { prefix: "/agents" });

function digestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

app.get("/health/live", async () => ({
  status: "ok",
  service: "momken-ai-platform-api",
}));

app.get("/health/ready", async (_request, reply) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ready", dependencies: { database: "ok" } };
  } catch {
    return reply.code(503).send({
      status: "not_ready",
      dependencies: { database: "unavailable" },
    });
  }
});

app.post(
  "/auth/login",
  {
    config: {
      rateLimit: { max: 5, timeWindow: "15 minutes" },
    },
  },
  async (request, reply) => {
    const body: unknown = request.body;
    if (!isRecord(body)) {
      return reply.code(400).send({ error: "INVALID_REQUEST" });
    }

    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const tenantSlug = typeof body.tenantSlug === "string" ? body.tenantSlug.trim() : "";

    if (
      username.length < 2 || username.length > 80 ||
      password.length < 1 || password.length > 128 || Buffer.byteLength(password, "utf8") > 72 ||
      tenantSlug.length < 2 || tenantSlug.length > 80
    ) {
      return reply.code(400).send({ error: "INVALID_CREDENTIALS" });
    }

    const user = await prisma.user.findUnique({
      where: { username },
      include: {
        memberships: {
          where: {
            tenant: { slug: tenantSlug, status: "ACTIVE" },
          },
          include: { tenant: true },
          take: 1,
        },
      },
    });

    const membership = user?.memberships[0];
    const validPassword = user
      ? await bcrypt.compare(password, user.passwordHash)
      : await bcrypt.compare(password, "$2a$12$C6UzMDM.H6dfI/f/IKcEe.0j8w0J0y0F0Vf1P1z8uG1qX4d6p7k8K");

    if (!user || !user.isActive || !membership || !validPassword) {
      return reply.code(401).send({ error: "INVALID_CREDENTIALS" });
    }

    const rawToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await prisma.authSession.create({
      data: {
        tokenHash: digestToken(rawToken),
        userId: user.id,
        tenantId: membership.tenantId,
        expiresAt,
      },
    });

    reply.setCookie(SESSION_COOKIE, rawToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
      },
      tenant: {
        id: membership.tenant.id,
        slug: membership.tenant.slug,
        name: membership.tenant.name,
      },
      role: membership.role,
      expiresAt: expiresAt.toISOString(),
    };
  },
);

app.get("/auth/me", async (request, reply) => {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) return reply.code(401).send({ error: "UNAUTHENTICATED" });

  const session = await prisma.authSession.findFirst({
    where: {
      tokenHash: digestToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { isActive: true },
      tenant: { status: "ACTIVE" },
    },
    include: {
      user: true,
      tenant: true,
    },
  });

  if (!session) {
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(401).send({ error: "UNAUTHENTICATED" });
  }

  const membership = await prisma.membership.findUnique({
    where: {
      tenantId_userId: {
        tenantId: session.tenantId,
        userId: session.userId,
      },
    },
  });

  if (!membership) {
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(401).send({ error: "UNAUTHENTICATED" });
  }

  return {
    user: {
      id: session.user.id,
      username: session.user.username,
      displayName: session.user.displayName,
    },
    tenant: {
      id: session.tenant.id,
      slug: session.tenant.slug,
      name: session.tenant.name,
    },
    role: membership.role,
    expiresAt: session.expiresAt.toISOString(),
  };
});

app.post("/auth/logout", async (request, reply) => {
  const token = request.cookies[SESSION_COOKIE];
  if (token) {
    await prisma.authSession.updateMany({
      where: { tokenHash: digestToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
  return reply.code(204).send();
});

const host = process.env.API_HOST ?? "0.0.0.0";
const port = Number(process.env.API_PORT ?? 4000);

try {
  await app.listen({ host, port });
} catch (error) {
  app.log.error(error);
  await prisma.$disconnect();
  process.exitCode = 1;
}

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
