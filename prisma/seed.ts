import path from "node:path";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client";

loadEnv({ path: path.join(__dirname, "..", ".env.local") });

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  if (!adminEmail) {
    throw new Error(
      "SEED_ADMIN_EMAIL env var is required to seed the initial admin roommate."
    );
  }
  const email = adminEmail.toLowerCase().trim();

  await prisma.allowedEmail.upsert({
    where: { email },
    update: {},
    create: { email },
  });

  const user = await prisma.user.upsert({
    where: { email },
    update: { isAdmin: true },
    create: { email, isAdmin: true },
  });

  console.log(`Seeded admin roommate: ${user.email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
