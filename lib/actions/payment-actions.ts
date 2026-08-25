"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { createPayment } from "@/lib/data/payments";

export interface PaymentFormState {
  status: "idle" | "error";
  message?: string;
}

export async function createPaymentAction(
  _prevState: PaymentFormState,
  formData: FormData
): Promise<PaymentFormState> {
  await requireUser();

  const fromUserId = (formData.get("fromUserId") ?? "").toString();
  const toUserId = (formData.get("toUserId") ?? "").toString();
  const amount = Number(formData.get("amount"));
  const note = (formData.get("note") ?? "").toString().trim() || null;

  try {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Amount must be a positive number.");
    }
    await createPayment({ fromUserId, toUserId, amount, note });
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Could not log payment.",
    };
  }

  revalidatePath("/");
  revalidatePath("/settle-up");
  redirect("/settle-up");
}
