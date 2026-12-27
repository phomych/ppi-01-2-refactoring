import type { CategoryTotals, Transaction, TransactionType } from "./types";
import { assertTransactions } from "./validation";

/**
 * Обчислює баланс: доходи мінус витрати.
 *
 * @param transactions - Записи; кожен перевіряється перед обчисленням.
 * @returns Баланс у гривнях, для порожнього масиву 0.
 * @throws {TypeError} Якщо якийсь запис некоректний.
 *
 * @example
 * calculateBalance([
 *   { type: "income", amount: 0.3, category: "Інше", date: "2026-03-01" },
 *   { type: "expense", amount: 0.1, category: "Їжа", date: "2026-03-02" },
 * ]); // 0.2
 */
export function calculateBalance(transactions: readonly Transaction[]): number {
  assertTransactions(transactions);
  const { income, expense } = sumByType(transactions);
  return toHryvnias(income - expense);
}

/**
 * Підсумовує доходи й витрати кожної категорії за один місяць.
 *
 * @param transactions - Записи; перевіряються всі, також з інших місяців.
 * @param year - Рік, наприклад 2026.
 * @param month - Місяць від 1 (січень) до 12 (грудень).
 * @returns Map: категорія -> доходи й витрати в гривнях. Якщо записів за місяць
 * немає, Map порожня.
 * @throws {RangeError} Якщо рік або місяць поза межами.
 * @throws {TypeError} Якщо якийсь запис некоректний.
 *
 * @example
 * getMonthlySummary(
 *   [{ type: "expense", amount: 120.5, category: "Їжа", date: "2026-03-01" }],
 *   2026,
 *   3,
 * ); // Map { "Їжа" => { income: 0, expense: 120.5 } }
 */
export function getMonthlySummary(
  transactions: readonly Transaction[],
  year: number,
  month: number,
): Map<string, CategoryTotals> {
  const prefix = monthPrefix(year, month);
  assertTransactions(transactions);

  const inMonth = transactions.filter(({ date }) => date.startsWith(prefix));
  const summary = new Map<string, CategoryTotals>();
  for (const [category, items] of Map.groupBy(inMonth, (item) => item.category)) {
    const { income, expense } = sumByType(items);
    summary.set(category, { income: toHryvnias(income), expense: toHryvnias(expense) });
  }
  return summary;
}

/** Суми в цілих копійках, щоб похибки дробів не накопичувалися. */
function sumByType(transactions: readonly Transaction[]): Record<TransactionType, number> {
  const totals = { income: 0, expense: 0 };
  for (const { type, amount } of transactions) {
    totals[type] += Math.round(amount * 100);
  }
  return totals;
}

function toHryvnias(cents: number): number {
  return cents / 100;
}

/** (2026, 3) -> «2026-03-». Рядок не залежить від часового поясу, на відміну від Date. */
function monthPrefix(year: number, month: number): string {
  if (!Number.isInteger(year) || year < 0 || year > 9999) {
    throw new RangeError(`Рік має бути цілим числом від 0 до 9999, отримано ${year}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Місяць має бути цілим числом від 1 до 12, отримано ${month}`);
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-`;
}
