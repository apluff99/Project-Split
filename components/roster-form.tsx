"use client";

import { useActionState } from "react";
import { addAllowedEmailAction, type RosterFormState } from "@/lib/actions/roster-actions";

const initialState: RosterFormState = { status: "idle" };

export default function RosterForm() {
  const [state, formAction, pending] = useActionState(addAllowedEmailAction, initialState);

  return (
    <form action={formAction} className="flex items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Add roommate by email
        <input
          name="email"
          type="email"
          required
          placeholder="roommate@example.com"
          className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {pending ? "Adding…" : "Add"}
      </button>
      {state.status === "error" && (
        <span className="text-sm text-red-600">{state.message}</span>
      )}
    </form>
  );
}
