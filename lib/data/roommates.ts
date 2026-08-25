import "server-only";
import { prisma } from "@/lib/db/prisma";

export function listRoommates() {
  return prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, isAdmin: true },
  });
}
