import type { ExpenseCategory } from "@/app/generated/prisma/client";

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  RENT: "Rent",
  ELECTRICITY: "Electricity",
  INTERNET: "Internet",
  GAS: "Gas",
  TV: "TV / Streaming",
  GROCERIES: "Groceries",
  MISC: "Misc",
  OTHER: "Other",
};

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExpenseCategory[];
