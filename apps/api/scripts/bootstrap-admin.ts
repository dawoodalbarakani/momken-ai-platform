import bcrypt from "bcryptjs";
import { prisma } from "@momken/database";

const required = ["BOOTSTRAP_TENANT_NAME", "BOOTSTRAP_TENANT_SLUG", "BOOTSTRAP_ADMIN_USERNAME", "BOOTSTRAP_ADMIN_PASSWORD"] as const;
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

const tenantName = process.env.BOOTSTRAP_TENANT_NAME!;
const tenantSlug = process.env.BOOTSTRAP_TENANT_SLUG!;
const username = process.env.BOOTSTRAP_ADMIN_USERNAME!;
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD!;

if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(tenantSlug)) {
  throw new Error("Tenant slug must be 2-63 lowercase letters, numbers, or hyphens.");
}
if (username.length < 3 || username.length > 80 || password.length < 12 || password.length > 128 || Buffer.byteLength(password, "utf8") > 72) {
  throw new Error("Admin username must be 3-80 characters and password 12-128 characters.");
}

try {
  const passwordHash = await bcrypt.hash(password, 12);
  const tenant = await prisma.tenant.upsert({
    where: { slug: tenantSlug },
    update: { name: tenantName },
    create: { slug: tenantSlug, name: tenantName },
  });
  const user = await prisma.user.upsert({
    where: { username },
    update: { passwordHash, isActive: true },
    create: { username, passwordHash, displayName: "Platform Administrator" },
  });
  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
    update: { role: "OWNER" },
    create: { tenantId: tenant.id, userId: user.id, role: "OWNER" },
  });
  process.stdout.write(`Bootstrap administrator ready for tenant '${tenant.slug}'.\n`);
} finally {
  await prisma.$disconnect();
}
