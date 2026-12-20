import Fastify from "fastify";
import { prisma } from "@momken/database";

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? "info" },
  trustProxy: process.env.TRUST_PROXY === "true",
});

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
