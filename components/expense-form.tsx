"use client";

import { useActionState, useState } from "react";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/categories";
import { displayName } from "@/lib/format";
import SplitEditor, { type RoommateOption } from "@/components/split-editor";
import type { ExpenseFormState } from "@/lib/actions/expense-actions";
import type { ExpenseCategory } from "@/app/generated/prisma/client";

const initialState: ExpenseFormState = { status: "idle" };

export interface ExpenseFormInitialValues {
  description: string;
  category: ExpenseCategory;
  totalAmount: number;
  date: string; // yyyy-mm-dd
  paidById: string;
  splits: Record<string, number>;
}

export default function ExpenseForm({
  action,
  roommates,
  currentUserId,
  initialValues,
}: {
  action: (state: ExpenseFormState, formData: FormData) => Promise<ExpenseFormState>;
  roommates: RoommateOption[];
  currentUserId: string;
  initialValues?: ExpenseFormInitialValues;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const [totalAmount, setTotalAmount] = useState(initialValues?.totalAmount ?? 0);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Description
        <input
          name="description"
          required
          defaultValue={initialValues?.description}
          placeholder="e.g. August electric bill"
          className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
        />
      </label>

      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Category
          <select
            name="category"
            defaultValue={initialValues?.category ?? "MISC"}
            className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Date
          <input
            type="date"
            name="date"
            required
            defaultValue={initialValues?.date ?? new Date().toISOString().slice(0, 10)}
            className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Total amount
          <input
            type="number"
            step="0.01"
            min="0.01"
            name="totalAmount"
            required
            value={totalAmount || ""}
            onChange={(e) => setTotalAmount(Number(e.target.value) || 0)}
            placeholder="0.00"
            className="rounded border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Paid by
          <select
            name="paidById"
            defaultValue={initialValues?.paidById ?? currentUserId}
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
        Receipt photo (optional)
        <input
          type="file"
          name="receipt"
          accept="image/*"
          capture="environment"
          className="rounded border border-black/15 bg-transparent px-3 py-2 text-sm dark:border-white/20"
        />
      </label>

      <SplitEditor
        roommates={roommates}
        totalAmount={totalAmount}
        initialSplits={initialValues?.splits}
      />

      {state.status === "error" && (
        <p className="text-sm text-red-600">{state.message}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {pending ? "Saving…" : "Save expense"}
      </button>
    </form>
  );
}
