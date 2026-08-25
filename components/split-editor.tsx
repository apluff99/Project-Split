"use client";

import { useState } from "react";
import { formatCurrency, displayName } from "@/lib/format";

export interface RoommateOption {
  id: string;
  name: string | null;
  email: string;
}

function equalSplit(totalAmount: number, roommateIds: string[]): Record<string, string> {
  if (roommateIds.length === 0) return {};
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / roommateIds.length);
  const remainder = totalCents - baseCents * roommateIds.length;

  const result: Record<string, string> = {};
  roommateIds.forEach((id, i) => {
    const cents = baseCents + (i < remainder ? 1 : 0);
    result[id] = (cents / 100).toFixed(2);
  });
  return result;
}

export default function SplitEditor({
  roommates,
  totalAmount,
  initialSplits,
}: {
  roommates: RoommateOption[];
  totalAmount: number;
  initialSplits?: Record<string, number>;
}) {
  const roommateIds = roommates.map((r) => r.id);

  function seedFromInitial(): Record<string, string> {
    const seeded: Record<string, string> = {};
    for (const id of roommateIds) {
      seeded[id] = (initialSplits?.[id] ?? 0).toFixed(2);
    }
    return seeded;
  }

  // While auto-splitting, amounts are derived fresh on every render from the
  // current total so they always stay in sync as the user types. Editing an
  // amount by hand switches to manual mode and freezes the current values.
  const [autoSplit, setAutoSplit] = useState(!initialSplits);
  const [manualSplits, setManualSplits] = useState<Record<string, string>>(seedFromInitial);

  const splits = autoSplit ? equalSplit(totalAmount, roommateIds) : manualSplits;

  const sum = Object.values(splits).reduce((s, v) => s + (Number(v) || 0), 0);
  const diff = Math.round((totalAmount - sum) * 100) / 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Split between roommates</span>
        <button
          type="button"
          onClick={() => setAutoSplit(true)}
          className="text-xs text-zinc-500 hover:underline"
        >
          Split equally
        </button>
      </div>
      <div className="flex flex-col gap-2 rounded border border-black/10 p-3 dark:border-white/15">
        {roommates.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3">
            <label htmlFor={`split-${r.id}`} className="text-sm">
              {displayName(r)}
            </label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-zinc-500">$</span>
              <input
                id={`split-${r.id}`}
                type="number"
                step="0.01"
                min="0"
                name="splitAmount"
                value={splits[r.id] ?? "0.00"}
                onChange={(e) => {
                  const next = { ...splits, [r.id]: e.target.value };
                  setAutoSplit(false);
                  setManualSplits(next);
                }}
                className="w-24 rounded border border-black/15 bg-transparent px-2 py-1 text-right text-sm dark:border-white/20"
              />
              <input type="hidden" name="splitUserId" value={r.id} />
            </div>
          </div>
        ))}
      </div>
      <p
        className={`text-xs ${Math.abs(diff) > 0.01 ? "text-red-600" : "text-zinc-500"}`}
      >
        {Math.abs(diff) > 0.01
          ? `Splits total ${formatCurrency(sum)}, which is ${formatCurrency(Math.abs(diff))} ${
              diff > 0 ? "short of" : "over"
            } the ${formatCurrency(totalAmount)} total.`
          : `Splits total ${formatCurrency(sum)} — matches the total.`}
      </p>
    </div>
  );
}
