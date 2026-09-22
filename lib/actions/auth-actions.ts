"use server";

import { z } from "zod";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import {
  canRequestCode,
  createLoginCode,
  isEmailAllowed,
  isVerifyLockedOut,
} from "@/lib/auth/otp";
import { sendLoginCodeEmail } from "@/lib/email/resend";

export interface RequestCodeState {
  status: "idle" | "sent" | "error";
  email?: string;
  message?: string;
}

const emailSchema = z.email();

export async function requestLoginCodeAction(
  _prevState: RequestCodeState,
  formData: FormData
): Promise<RequestCodeState> {
  const raw = formData.get("email");
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Enter a valid email address." };
  }
  const email = parsed.data.toLowerCase().trim();

  const allowed = await isEmailAllowed(email);
  if (!allowed) {
    return {
      status: "error",
      message: "That email isn't on the roommate list yet. Ask an admin to add it.",
    };
  }

  if (!(await canRequestCode(email))) {
    return {
      status: "error",
      message: "Too many codes requested. Wait a few minutes and try again.",
    };
  }

  const code = await createLoginCode(email);
  await sendLoginCodeEmail(email, code);

  return { status: "sent", email };
}

export interface VerifyCodeState {
  status: "idle" | "error";
  message?: string;
}

export async function verifyLoginCodeAction(
  _prevState: VerifyCodeState,
  formData: FormData
): Promise<VerifyCodeState> {
  const email = (formData.get("email") ?? "").toString();
  const code = (formData.get("code") ?? "").toString();
  const callbackUrl = (formData.get("callbackUrl") ?? "/").toString();

  // Enforcement also lives in the authorize callback; this check exists so a
  // locked-out roommate sees why, instead of a generic "invalid code".
  if (await isVerifyLockedOut(email)) {
    return {
      status: "error",
      message: "Too many incorrect codes. Wait a few minutes and try again.",
    };
  }

  try {
    await signIn("credentials", { email, code, redirectTo: callbackUrl });
    return { status: "idle" };
  } catch (error) {
    if (error instanceof AuthError) {
      return { status: "error", message: "That code is invalid or expired." };
    }
    throw error;
  }
}
