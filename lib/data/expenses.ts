import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { ExpenseCategory } from "@/app/generated/prisma/client";

export interface ExpenseSplitInput {
  userId: string;
  shareAmount: number;
}

export interface CreateExpenseInput {
  description: string;
  category: ExpenseCategory;
  totalAmount: number;
  date: Date;
  paidById: string;
  receiptPhotoUrl?: string | null;
  splits: ExpenseSplitInput[];
}

const ROUNDING_TOLERANCE_CENTS = 1;

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function assertSplitsMatchTotal(totalAmount: number, splits: ExpenseSplitInput[]) {
  if (splits.length === 0) {
    throw new Error("An expense needs at least one split.");
  }
  const totalCents = toCents(totalAmount);
  const splitCents = splits.reduce((sum, s) => sum + toCents(s.shareAmount), 0);
  if (Math.abs(totalCents - splitCents) > ROUNDING_TOLERANCE_CENTS) {
    throw new Error(
      `Splits (${(splitCents / 100).toFixed(2)}) must add up to the total (${totalAmount.toFixed(2)}).`
    );
  }
}

export async function createExpense(input: CreateExpenseInput) {
  assertSplitsMatchTotal(input.totalAmount, input.splits);

  return prisma.expense.create({
    data: {
      description: input.description,
      category: input.category,
      totalAmount: input.totalAmount,
      date: input.date,
      paidById: input.paidById,
      receiptPhotoUrl: input.receiptPhotoUrl ?? null,
      splits: {
        create: input.splits.map((s) => ({
          userId: s.userId,
          shareAmount: s.shareAmount,
        })),
      },
    },
    include: { splits: true },
  });
}

export async function updateExpense(id: string, input: CreateExpenseInput) {
  assertSplitsMatchTotal(input.totalAmount, input.splits);

  return prisma.$transaction(async (tx) => {
    await tx.expenseSplit.deleteMany({ where: { expenseId: id } });
    return tx.expense.update({
      where: { id },
      data: {
        description: input.description,
        category: input.category,
        totalAmount: input.totalAmount,
        date: input.date,
        paidById: input.paidById,
        receiptPhotoUrl: input.receiptPhotoUrl ?? null,
        splits: {
          create: input.splits.map((s) => ({
            userId: s.userId,
            shareAmount: s.shareAmount,
          })),
        },
      },
      include: { splits: true },
    });
  });
}

export function listExpenses(filter?: { category?: ExpenseCategory }) {
  return prisma.expense.findMany({
    where: filter?.category ? { category: filter.category } : undefined,
    orderBy: { date: "desc" },
    include: {
      paidBy: { select: { id: true, name: true, email: true } },
      splits: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
}

export function getExpense(id: string) {
  return prisma.expense.findUnique({
    where: { id },
    include: { splits: true },
  });
}

export async function deleteExpense(id: string) {
  await prisma.expense.delete({ where: { id } });
}
