"use client";

import { useActionState } from "react";
import { createPaymentAction, type PaymentFormState } from "@/lib/actions/payment-actions";
import { displayName } from "@/lib/format";
import type { RoommateOption } from "@/components/split-editor";

const initialState: PaymentFormState = { status: "idle" };

export default function SettleUpForm({
  roommates,
  currentUserId,
}: {
  roommates: RoommateOption[];
  currentUserId: string;
}) {
  const [state, formAction, pending] = useActionState(createPaymentAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4 rounded border border-black/10 p-4 dark:border-white/15">
      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1 text-sm">
          From
          <select
            name="fromUserId"
            defaultValue={currentUserId}
            className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
          >
            {roommates.map((r) => (
              <option key={r.id} value={r.id}>
                {displayName(r)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          To
          <select
            name="toUserId"
            defaultValue={roommates.find((r) => r.id !== currentUserId)?.id}
            className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
          >
            {roommates.map((r) => (
              <option key={r.id} value={r.id}>
                {displayName(r)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Amount
        <input
          type="number"
          step="0.01"
          min="0.01"
          name="amount"
          required
          placeholder="0.00"
          className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Note (optional)
        <input
          name="note"
          placeholder="e.g. Venmo"
          className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
        />
      </label>
      {state.status === "error" && <p className="text-sm text-red-600">{state.message}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-fit rounded bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {pending ? "Logging…" : "Log payment"}
      </button>
    </form>
  );
}
