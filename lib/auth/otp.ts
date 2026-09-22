import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";

const CODE_TTL_MINUTES = 10;
const CODE_LOOKBACK = 5;

// Throttling. A 6-digit code has a million possibilities, so unlimited
// guesses would eventually succeed; these caps are per-email and per-window.
const THROTTLE_WINDOW_MINUTES = 15;
const MAX_FAILED_ATTEMPTS = 10;
const MAX_CODE_REQUESTS = 5;

function windowStart(): Date {
  return new Date(Date.now() - THROTTLE_WINDOW_MINUTES * 60 * 1000);
}


function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

export function generateOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export async function isEmailAllowed(email: string): Promise<boolean> {
  const allowed = await prisma.allowedEmail.findUnique({
    where: { email: normalizeEmail(email) },
  });
  return allowed !== null;
}

/**
 * True once an email has failed too many code guesses recently. Checked both
 * in the login server action (so the UI can explain the lockout) and inside
 * the Credentials authorize callback (so posting straight to the endpoint,
 * bypassing the UI, is still blocked).
 */
export async function isVerifyLockedOut(email: string): Promise<boolean> {
  const failures = await prisma.loginAttempt.count({
    where: { email: normalizeEmail(email), createdAt: { gt: windowStart() } },
  });
  return failures >= MAX_FAILED_ATTEMPTS;
}

/** Caps how many codes one email can request, so nobody can be mail-bombed. */
export async function canRequestCode(email: string): Promise<boolean> {
  const recent = await prisma.loginCode.count({
    where: { email: normalizeEmail(email), createdAt: { gt: windowStart() } },
  });
  return recent < MAX_CODE_REQUESTS;
}

export async function createLoginCode(email: string): Promise<string> {
  const normalizedEmail = normalizeEmail(email);
  const code = generateOtp();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);

  await prisma.loginCode.create({
    data: { email: normalizedEmail, codeHash, expiresAt },
  });

  return code;
}

export async function verifyLoginCode(
  email: string,
  code: string
): Promise<boolean> {
  const normalizedEmail = normalizeEmail(email);

  if (await isVerifyLockedOut(normalizedEmail)) return false;

  const candidates = await prisma.loginCode.findMany({
    where: {
      email: normalizedEmail,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    take: CODE_LOOKBACK,
  });

  for (const candidate of candidates) {
    if (await bcrypt.compare(code, candidate.codeHash)) {
      await prisma.loginCode.update({
        where: { id: candidate.id },
        data: { consumedAt: new Date() },
      });
      // Clear the failure history so a few typos before a correct code don't
      // leave a legitimate roommate one mistake away from a lockout.
      await prisma.loginAttempt.deleteMany({ where: { email: normalizedEmail } });
      return true;
    }
  }

  // Wrong guess — record it so repeated attempts trip the lockout above.
  await prisma.loginAttempt.create({ data: { email: normalizedEmail } });
  return false;
}
