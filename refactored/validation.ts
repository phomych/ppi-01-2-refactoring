import type { Transaction } from "./types";

/**
 * Перевіряє, що дані справді є масивом записів: типи TypeScript не захищають
 * від помилок у JSON.
 *
 * @param input - Дані з файлу, форми чи API.
 * @throws {TypeError} Якщо це не масив або запис некоректний. Повідомлення
 * містить номер запису, починаючи з 1.
 *
 * @example
 * assertTransactions([{ type: "Income", amount: 5, category: "Інше", date: "2026-03-01" }]);
 * // TypeError: Запис №1: невідомий type «Income»
 */
export function assertTransactions(input: unknown): asserts input is Transaction[] {
  if (!Array.isArray(input)) {
    throw new TypeError("Очікується масив записів");
  }
  // На відміну від forEach, цикл не пропускає порожні місця масиву
  for (const [index, item] of input.entries()) {
    const problem = findProblem(item);
    if (problem !== undefined) {
      throw new TypeError(`Запис №${index + 1}: ${problem}`);
    }
  }
}

function findProblem(item: unknown): string | undefined {
  if (typeof item !== "object" || item === null) return "очікується об'єкт";

  const { type, amount, category, date } = item as Record<string, unknown>;
  if (type !== "income" && type !== "expense") return `невідомий type «${type}»`;
  if (typeof amount !== "number" || !isMoney(amount)) {
    return `amount має бути числом до двох знаків після коми, отримано «${amount}»`;
  }
  if (typeof category !== "string" || category.trim() === "") return "порожня category";
  if (typeof date !== "string" || !isIsoDate(date)) {
    return `date має бути датою РРРР-ММ-ДД, отримано «${date}»`;
  }
  return undefined;
}

/** Допуск пропускає лише похибку подання дробів, наприклад 0.1 + 0.2. */
function isMoney(amount: number): boolean {
  const cents = amount * 100;
  const tolerance = Math.abs(cents) * Number.EPSILON * 4;
  return Number.isSafeInteger(Math.round(cents)) && Math.abs(cents - Math.round(cents)) <= tolerance;
}

/** Перевіряє і формат, і те, що такий день є в календарі. */
function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
