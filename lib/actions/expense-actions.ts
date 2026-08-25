"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";
import {
  createExpense,
  deleteExpense,
  updateExpense,
  type ExpenseSplitInput,
} from "@/lib/data/expenses";
import { uploadReceiptPhoto } from "@/lib/upload/blob";
import type { ExpenseCategory } from "@/app/generated/prisma/client";

export interface ExpenseFormState {
  status: "idle" | "error";
  message?: string;
}

function parseSplits(formData: FormData): ExpenseSplitInput[] {
  const userIds = formData.getAll("splitUserId").map(String);
  const amounts = formData.getAll("splitAmount").map(String);

  return userIds
    .map((userId, i) => ({ userId, shareAmount: Number(amounts[i]) }))
    .filter((s) => s.userId && Number.isFinite(s.shareAmount) && s.shareAmount !== 0);
}

async function submitExpense(formData: FormData) {
  const user = await requireUser();

  const description = (formData.get("description") ?? "").toString().trim();
  const category = (formData.get("category") ?? "").toString() as ExpenseCategory;
  const totalAmount = Number(formData.get("totalAmount"));
  const dateValue = (formData.get("date") ?? "").toString();
  const paidById = (formData.get("paidById") ?? user.id).toString();
  const splits = parseSplits(formData);

  if (!description) throw new Error("Description is required.");
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error("Total amount must be a positive number.");
  }
  if (!dateValue) throw new Error("Date is required.");

  let receiptPhotoUrl: string | undefined;
  const receipt = formData.get("receipt");
  if (receipt instanceof File && receipt.size > 0) {
    receiptPhotoUrl = await uploadReceiptPhoto(receipt);
  }

  return {
    description,
    category,
    totalAmount,
    date: new Date(dateValue),
    paidById,
    receiptPhotoUrl,
    splits,
  };
}

export async function createExpenseAction(
  _prevState: ExpenseFormState,
  formData: FormData
): Promise<ExpenseFormState> {
  try {
    const input = await submitExpense(formData);
    await createExpense(input);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Could not save expense.",
    };
  }

  revalidatePath("/");
  revalidatePath("/expenses");
  redirect("/expenses");
}

export async function updateExpenseAction(
  expenseId: string,
  _prevState: ExpenseFormState,
  formData: FormData
): Promise<ExpenseFormState> {
  try {
    const input = await submitExpense(formData);
    await updateExpense(expenseId, input);
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Could not save expense.",
    };
  }

  revalidatePath("/");
  revalidatePath("/expenses");
  redirect("/expenses");
}

export async function deleteExpenseAction(expenseId: string) {
  await requireUser();
  await deleteExpense(expenseId);
  revalidatePath("/");
  revalidatePath("/expenses");
}
