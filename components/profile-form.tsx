"use client";

import { useActionState } from "react";
import { updateProfileAction, type ProfileFormState } from "@/lib/actions/profile-actions";

const initialState: ProfileFormState = { status: "idle" };

export default function ProfileForm({ currentName }: { currentName: string | null }) {
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState);

  return (
    <form action={formAction} className="flex items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Your display name
        <input
          name="name"
          required
          defaultValue={currentName ?? ""}
          placeholder="e.g. Jordan"
          className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {pending ? "Saving…" : "Save"}
      </button>
      {state.status === "saved" && (
        <span className="text-sm text-green-600">Saved.</span>
      )}
    </form>
  );
}
