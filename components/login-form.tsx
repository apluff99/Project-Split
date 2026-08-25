"use client";

import { useActionState, useState } from "react";
import {
  requestLoginCodeAction,
  verifyLoginCodeAction,
  type RequestCodeState,
  type VerifyCodeState,
} from "@/lib/actions/auth-actions";

const initialRequestState: RequestCodeState = { status: "idle" };
const initialVerifyState: VerifyCodeState = { status: "idle" };

export default function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [requestState, requestAction, requestPending] = useActionState(
    requestLoginCodeAction,
    initialRequestState
  );
  const [verifyState, verifyAction, verifyPending] = useActionState(
    verifyLoginCodeAction,
    initialVerifyState
  );
  const [email, setEmail] = useState("");

  const sentEmail = requestState.status === "sent" ? requestState.email : undefined;

  if (sentEmail) {
    return (
      <form action={verifyAction} className="flex flex-col gap-4">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          We sent a 6-digit code to <strong>{sentEmail}</strong>. It expires
          in 10 minutes.
        </p>
        <input type="hidden" name="email" value={sentEmail} />
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <label className="flex flex-col gap-1 text-sm">
          Login code
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            className="rounded border border-black/15 bg-transparent px-3 py-2 tracking-widest dark:border-white/20"
          />
        </label>
        {verifyState.status === "error" && (
          <p className="text-sm text-red-600">{verifyState.message}</p>
        )}
        <button
          type="submit"
          disabled={verifyPending}
          className="rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {verifyPending ? "Verifying…" : "Verify & sign in"}
        </button>
      </form>
    );
  }

  return (
    <form action={requestAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input
          name="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
        />
      </label>
      {requestState.status === "error" && (
        <p className="text-sm text-red-600">{requestState.message}</p>
      )}
      <button
        type="submit"
        disabled={requestPending}
        className="rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {requestPending ? "Sending…" : "Send login code"}
      </button>
    </form>
  );
}
