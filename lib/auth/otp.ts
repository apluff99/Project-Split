import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";

const CODE_TTL_MINUTES = 10;
const CODE_LOOKBACK = 5;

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
      return true;
    }
  }

  return false;
}
