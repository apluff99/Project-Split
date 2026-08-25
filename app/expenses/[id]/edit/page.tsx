import { notFound } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { listRoommates } from "@/lib/data/roommates";
import { getExpense } from "@/lib/data/expenses";
import { updateExpenseAction } from "@/lib/actions/expense-actions";
import ExpenseForm from "@/components/expense-form";

export default async function EditExpensePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const [roommates, expense] = await Promise.all([
    listRoommates(),
    getExpense(id),
  ]);

  if (!expense) notFound();

  const splits: Record<string, number> = {};
  for (const s of expense.splits) {
    splits[s.userId] = Number(s.shareAmount);
  }

  const boundAction = updateExpenseAction.bind(null, id);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Edit expense</h1>
      <ExpenseForm
        action={boundAction}
        roommates={roommates}
        currentUserId={user.id}
        initialValues={{
          description: expense.description,
          category: expense.category,
          totalAmount: Number(expense.totalAmount),
          date: expense.date.toISOString().slice(0, 10),
          paidById: expense.paidById,
          splits,
        }}
      />
    </div>
  );
}
