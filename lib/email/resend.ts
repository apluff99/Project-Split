import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendLoginCodeEmail(email: string, code: string) {
  await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL ?? "Project Split <onboarding@resend.dev>",
    to: email,
    subject: `${code} is your Project Split login code`,
    text: `Your one-time login code is ${code}. It expires in 10 minutes. If you didn't request this, you can ignore this email.`,
  });
}
