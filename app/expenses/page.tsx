import Link from "next/link";
import { requireUser } from "@/lib/dal";
import { listExpenses } from "@/lib/data/expenses";
import { deleteExpenseAction } from "@/lib/actions/expense-actions";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/categories";
import { formatCurrency, formatDate, displayName } from "@/lib/format";
import type { ExpenseCategory } from "@/app/generated/prisma/client";

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  await requireUser();
  const { category } = await searchParams;
  const validCategory = CATEGORIES.includes(category as ExpenseCategory)
    ? (category as ExpenseCategory)
    : undefined;

  const expenses = await listExpenses(
    validCategory ? { category: validCategory } : undefined
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Expenses</h1>
        <Link
          href="/expenses/new"
          className="rounded bg-zinc-900 px-3 py-1.5 text-sm text-white dark:bg-white dark:text-black"
        >
          Add expense
        </Link>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <Link
          href="/expenses"
          className={`rounded px-2 py-1 ${!validCategory ? "bg-zinc-900 text-white dark:bg-white dark:text-black" : "border border-black/15 dark:border-white/20"}`}
        >
          All
        </Link>
        {CATEGORIES.map((c) => (
          <Link
            key={c}
            href={`/expenses?category=${c}`}
            className={`rounded px-2 py-1 ${validCategory === c ? "bg-zinc-900 text-white dark:bg-white dark:text-black" : "border border-black/15 dark:border-white/20"}`}
          >
            {CATEGORY_LABELS[c]}
          </Link>
        ))}
      </div>

      {expenses.length === 0 ? (
        <p className="text-sm text-zinc-500">No expenses yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
          {expenses.map((expense) => (
            <li key={expense.id} className="flex flex-col gap-1 py-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{expense.description}</p>
                  <p className="text-xs text-zinc-500">
                    {CATEGORY_LABELS[expense.category]} · {formatDate(expense.date)} ·
                    paid by {displayName(expense.paidBy)}
                  </p>
                </div>
                <p className="font-semibold">{formatCurrency(Number(expense.totalAmount))}</p>
              </div>
              <p className="text-xs text-zinc-500">
                Split:{" "}
                {expense.splits
                  .map((s) => `${displayName(s.user)} ${formatCurrency(Number(s.shareAmount))}`)
                  .join(", ")}
              </p>
              {expense.receiptPhotoUrl && (
                <a
                  href={expense.receiptPhotoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-zinc-500 underline"
                >
                  View receipt
                </a>
              )}
              <div className="mt-1 flex gap-3 text-xs">
                <Link href={`/expenses/${expense.id}/edit`} className="hover:underline">
                  Edit
                </Link>
                <form
                  action={async () => {
                    "use server";
                    await deleteExpenseAction(expense.id);
                  }}
                >
                  <button type="submit" className="text-red-600 hover:underline">
                    Delete
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
