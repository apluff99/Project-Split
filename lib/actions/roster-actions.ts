"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/dal";
import { addAllowedEmail, removeAllowedEmail } from "@/lib/data/allowed-emails";

export interface RosterFormState {
  status: "idle" | "error";
  message?: string;
}

export async function addAllowedEmailAction(
  _prevState: RosterFormState,
  formData: FormData
): Promise<RosterFormState> {
  const admin = await requireAdmin();
  const email = (formData.get("email") ?? "").toString().trim();

  if (!email || !email.includes("@")) {
    return { status: "error", message: "Enter a valid email address." };
  }

  await addAllowedEmail(email, admin.id);
  revalidatePath("/settings");
  return { status: "idle" };
}

export async function removeAllowedEmailAction(email: string) {
  await requireAdmin();
  await removeAllowedEmail(email);
  revalidatePath("/settings");
}
