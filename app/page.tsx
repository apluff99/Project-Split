import Link from "next/link";
import { requireUser } from "@/lib/dal";
import { listExpenses } from "@/lib/data/expenses";
import { listPayments } from "@/lib/data/payments";
import { listRoommates } from "@/lib/data/roommates";
import { computeBalances, centsToAmount } from "@/lib/balances";
import { formatCurrency, formatDate, displayName } from "@/lib/format";

export default async function DashboardPage() {
  const user = await requireUser();
  const [expenses, payments, roommates] = await Promise.all([
    listExpenses(),
    listPayments(),
    listRoommates(),
  ]);

  const { pairs, netByUserCents } = computeBalances(expenses, payments);
  const roommateById = new Map(roommates.map((r) => [r.id, r]));

  const myPairs = pairs
    .filter((p) => p.userAId === user.id || p.userBId === user.id)
    .map((p) => {
      const otherId = p.userAId === user.id ? p.userBId : p.userAId;
      // amountCents positive means userA owes userB.
      const iOweCents = p.userAId === user.id ? p.amountCents : -p.amountCents;
      return { otherId, iOweCents };
    })
    .filter((p) => p.iOweCents !== 0);

  const myNetCents = netByUserCents.get(user.id) ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-2 text-lg">
          {myNetCents === 0 && "You're all settled up."}
          {myNetCents > 0 &&
            `You're owed ${formatCurrency(centsToAmount(myNetCents))} overall.`}
          {myNetCents < 0 &&
            `You owe ${formatCurrency(centsToAmount(-myNetCents))} overall.`}
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-zinc-500">Balances</h2>
        {myPairs.length === 0 ? (
          <p className="text-sm text-zinc-500">No open balances with anyone.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {myPairs.map(({ otherId, iOweCents }) => {
              const other = roommateById.get(otherId);
              return (
                <li key={otherId} className="flex justify-between">
                  <span>{other ? displayName(other) : "Unknown"}</span>
                  <span className={iOweCents > 0 ? "text-red-600" : "text-green-600"}>
                    {iOweCents > 0
                      ? `You owe ${formatCurrency(centsToAmount(iOweCents))}`
                      : `Owes you ${formatCurrency(centsToAmount(-iOweCents))}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <Link href="/settle-up" className="w-fit text-sm text-zinc-500 underline">
          Settle up
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-zinc-500">Recent expenses</h2>
          <Link href="/expenses" className="text-sm underline">
            View all
          </Link>
        </div>
        {expenses.length === 0 ? (
          <p className="text-sm text-zinc-500">No expenses logged yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
            {expenses.slice(0, 5).map((expense) => (
              <li
                key={expense.id}
                className="flex items-center justify-between py-2 text-sm"
              >
                <div>
                  <p>{expense.description}</p>
                  <p className="text-xs text-zinc-500">
                    {formatDate(expense.date)} · paid by {displayName(expense.paidBy)}
                  </p>
                </div>
                <p className="font-medium">
                  {formatCurrency(Number(expense.totalAmount))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
