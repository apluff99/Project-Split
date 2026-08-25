import "server-only";
import { prisma } from "@/lib/db/prisma";

export interface CreatePaymentInput {
  fromUserId: string;
  toUserId: string;
  amount: number;
  note?: string | null;
}

export async function createPayment(input: CreatePaymentInput) {
  if (input.fromUserId === input.toUserId) {
    throw new Error("A payment must be between two different people.");
  }
  if (input.amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  return prisma.payment.create({
    data: {
      fromUserId: input.fromUserId,
      toUserId: input.toUserId,
      amount: input.amount,
      note: input.note ?? null,
    },
  });
}

export function listPayments() {
  return prisma.payment.findMany({
    orderBy: { date: "desc" },
    include: {
      fromUser: { select: { id: true, name: true, email: true } },
      toUser: { select: { id: true, name: true, email: true } },
    },
  });
}
