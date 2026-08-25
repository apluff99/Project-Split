"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/dal";
import { prisma } from "@/lib/db/prisma";

export interface ProfileFormState {
  status: "idle" | "error" | "saved";
}

export async function updateProfileAction(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const user = await requireUser();
  const name = (formData.get("name") ?? "").toString().trim();

  if (!name) {
    return { status: "error" };
  }

  await prisma.user.update({ where: { id: user.id }, data: { name } });
  revalidatePath("/settings");
  revalidatePath("/");
  return { status: "saved" };
}
