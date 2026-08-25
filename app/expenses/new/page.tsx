import { requireUser } from "@/lib/dal";
import { listRoommates } from "@/lib/data/roommates";
import { createExpenseAction } from "@/lib/actions/expense-actions";
import ExpenseForm from "@/components/expense-form";

export default async function NewExpensePage() {
  const user = await requireUser();
  const roommates = await listRoommates();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Add an expense</h1>
      <ExpenseForm
        action={createExpenseAction}
        roommates={roommates}
        currentUserId={user.id}
      />
    </div>
  );
}
