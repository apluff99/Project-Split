import { requireUser } from "@/lib/dal";
import { listRoommates } from "@/lib/data/roommates";
import { listPayments } from "@/lib/data/payments";
import { listExpenses } from "@/lib/data/expenses";
import { computeBalances, centsToAmount } from "@/lib/balances";
import { formatCurrency, formatDate, displayName } from "@/lib/format";
import SettleUpForm from "@/components/settle-up-form";

export default async function SettleUpPage() {
  const user = await requireUser();
  const [roommates, payments, expenses] = await Promise.all([
    listRoommates(),
    listPayments(),
    listExpenses(),
  ]);

  const { pairs } = computeBalances(expenses, payments);
  const roommateById = new Map(roommates.map((r) => [r.id, r]));

  const suggestions = pairs
    .filter((p) => p.amountCents !== 0)
    .map((p) => {
      const debtorId = p.amountCents > 0 ? p.userAId : p.userBId;
      const creditorId = p.amountCents > 0 ? p.userBId : p.userAId;
      return { debtorId, creditorId, amount: centsToAmount(Math.abs(p.amountCents)) };
    });

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">Settle up</h1>

      {suggestions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-zinc-500">Suggested payments</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {suggestions.map((s) => (
              <li key={`${s.debtorId}-${s.creditorId}`}>
                {displayName(roommateById.get(s.debtorId)!)} owes{" "}
                {displayName(roommateById.get(s.creditorId)!)}{" "}
                <strong>{formatCurrency(s.amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-zinc-500">Log a payment</h2>
        <SettleUpForm roommates={roommates} currentUserId={user.id} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-zinc-500">Payment history</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-zinc-500">No payments logged yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-black/10 text-sm dark:divide-white/10">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span>
                  {displayName(p.fromUser)} → {displayName(p.toUser)}
                  {p.note && <span className="text-zinc-500"> ({p.note})</span>}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-zinc-500">{formatDate(p.date)}</span>
                  <span className="font-medium">{formatCurrency(Number(p.amount))}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
