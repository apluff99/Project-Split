export interface BalanceExpenseInput {
  paidById: string;
  splits: { userId: string; shareAmount: unknown }[];
}

export interface BalancePaymentInput {
  fromUserId: string;
  toUserId: string;
  amount: unknown;
}

export interface PairwiseBalance {
  userAId: string;
  userBId: string;
  /** Positive: userA owes userB. Negative: userB owes userA. In cents. */
  amountCents: number;
}

function toCents(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  return Math.round(num * 100);
}

function pairKey(a: string, b: string): [string, string, number] {
  return a < b ? [a, b, 1] : [b, a, -1];
}

/**
 * Computes net pairwise balances (in cents) between every pair of users who
 * have ever shared an expense or payment, plus each user's overall net
 * position (positive = they're owed money overall).
 */
export function computeBalances(
  expenses: BalanceExpenseInput[],
  payments: BalancePaymentInput[]
) {
  const pairwiseCents = new Map<string, number>();

  function addDebt(debtorId: string, creditorId: string, cents: number) {
    if (debtorId === creditorId || cents === 0) return;
    const [a, b, sign] = pairKey(debtorId, creditorId);
    const key = `${a}|${b}`;
    pairwiseCents.set(key, (pairwiseCents.get(key) ?? 0) + sign * cents);
  }

  for (const expense of expenses) {
    for (const split of expense.splits) {
      if (split.userId === expense.paidById) continue;
      addDebt(split.userId, expense.paidById, toCents(split.shareAmount));
    }
  }

  for (const payment of payments) {
    // Paying down a debt is the inverse of owing it.
    addDebt(payment.toUserId, payment.fromUserId, toCents(payment.amount));
  }

  const pairs: PairwiseBalance[] = [];
  const netByUserCents = new Map<string, number>();

  for (const [key, amountCents] of pairwiseCents) {
    if (amountCents === 0) continue;
    const [userAId, userBId] = key.split("|");
    pairs.push({ userAId, userBId, amountCents });

    netByUserCents.set(userAId, (netByUserCents.get(userAId) ?? 0) - amountCents);
    netByUserCents.set(userBId, (netByUserCents.get(userBId) ?? 0) + amountCents);
  }

  return { pairs, netByUserCents };
}

export function centsToAmount(cents: number): number {
  return Math.round(cents) / 100;
}
