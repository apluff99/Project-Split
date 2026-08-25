import "server-only";
import { prisma } from "@/lib/db/prisma";

export function listAllowedEmails() {
  return prisma.allowedEmail.findMany({
    orderBy: { createdAt: "asc" },
  });
}

export async function addAllowedEmail(email: string, addedById: string) {
  const normalized = email.toLowerCase().trim();
  await prisma.allowedEmail.upsert({
    where: { email: normalized },
    update: {},
    create: { email: normalized, addedById },
  });
}

export async function removeAllowedEmail(email: string) {
  const normalized = email.toLowerCase().trim();
  await prisma.allowedEmail.delete({ where: { email: normalized } });
}
