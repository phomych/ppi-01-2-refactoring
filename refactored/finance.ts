// finance.ts

type TransactionType = "income" | "expense";

/** Доходи та витрати однієї категорії. */
export interface CategoryTotals {
  income: number;
  expense: number;
}

/** Перевірений запис. Сума переведена в цілі копійки. */
interface Transaction {
  recordNumber: number;
  type: TransactionType;
  kopiykas: number;
  category: string;
  year: number;
  month: number;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Помилки ----------

function fail(recordNumber: number, reason: string): never {
  throw new Error(`Запис №${recordNumber}: ${reason}`);
}

function formatValue(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "object" && value !== null) return "об'єкт або масив";
  return String(value);
}

// ---------- Перевірка даних ----------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseType(value: unknown, recordNumber: number): TransactionType {
  if (value === "income" || value === "expense") return value;
  return fail(recordNumber, `невідомий type: ${formatValue(value)}`);
}

function parseKopiykas(value: unknown, recordNumber: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(recordNumber, `amount має бути скінченним числом: ${formatValue(value)}`);
  }

  const scaled = value * 100;
  const kopiykas = Math.round(scaled);

  if (!Number.isSafeInteger(kopiykas)) {
    fail(recordNumber, `завелика сума: ${value}`);
  }

  // Допуск покриває лише похибку подання дробових чисел (наприклад, 1.15 * 100).
  const tolerance = Math.abs(scaled) * Number.EPSILON * 4;
  if (Math.abs(scaled - kopiykas) > tolerance) {
    fail(recordNumber, `amount має більше двох знаків після коми: ${value}`);
  }

  return kopiykas;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function parseDate(
  value: unknown,
  recordNumber: number,
): { year: number; month: number } {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    fail(recordNumber, `date має бути рядком РРРР-ММ-ДД: ${formatValue(value)}`);
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  if (month < 1 || month > 12 || day < 1 || day > getDaysInMonth(year, month)) {
    fail(recordNumber, `неіснуюча дата: ${value}`);
  }

  return { year, month };
}

function parseCategory(value: unknown, recordNumber: number): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail(recordNumber, `category має бути непорожнім рядком: ${formatValue(value)}`);
  }
  return value;
}

function parseTransaction(value: unknown, recordNumber: number): Transaction {
  if (!isObject(value)) {
    fail(recordNumber, "запис має бути об'єктом");
  }

  return {
    recordNumber,
    type: parseType(value["type"], recordNumber),
    kopiykas: parseKopiykas(value["amount"], recordNumber),
    category: parseCategory(value["category"], recordNumber),
    ...parseDate(value["date"], recordNumber),
  };
}

function parseTransactions(input: unknown): Transaction[] {
  if (!Array.isArray(input)) {
    throw new TypeError("Очікується масив записів");
  }
  // Array.from, на відміну від map, не пропускає "дірки" в масиві.
  return Array.from(input, (item: unknown, index) =>
    parseTransaction(item, index + 1),
  );
}

// ---------- Обчислення ----------

function addKopiykas(total: number, delta: number, recordNumber: number): number {
  const sum = total + delta;
  if (!Number.isSafeInteger(sum)) {
    fail(recordNumber, "підсумок виходить за межі точних обчислень");
  }
  return sum;
}

function toHryvnias(kopiykas: number): number {
  return kopiykas / 100;
}

function getSignedKopiykas({ type, kopiykas }: Transaction): number {
  return type === "income" ? kopiykas : -kopiykas;
}

function isInMonth(item: Transaction, year: number, month: number): boolean {
  return item.year === year && item.month === month;
}

function addToTotals(totals: CategoryTotals, item: Transaction): CategoryTotals {
  return {
    ...totals,
    [item.type]: addKopiykas(totals[item.type], item.kopiykas, item.recordNumber),
  };
}

function groupByCategory(
  items: readonly Transaction[],
): Map<string, CategoryTotals> {
  const summary = new Map<string, CategoryTotals>();
  for (const item of items) {
    const totals = summary.get(item.category) ?? { income: 0, expense: 0 };
    summary.set(item.category, addToTotals(totals, item));
  }
  return summary;
}

function totalsToHryvnias({ income, expense }: CategoryTotals): CategoryTotals {
  return { income: toHryvnias(income), expense: toHryvnias(expense) };
}

function assertPeriod(year: number, month: number): void {
  if (!Number.isInteger(year) || year < 0 || year > 9999) {
    throw new RangeError(`year має бути цілим числом від 0 до 9999: ${year}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`month має бути цілим числом від 1 до 12: ${month}`);
  }
}

// ---------- Публічні функції ----------

/**
 * Обчислює баланс за всіма записами: доходи мінус витрати.
 *
 * @param transactions - Масив записів із JSON. Кожен запис перевіряється.
 * @returns Баланс у гривнях. Для порожнього масиву повертає 0.
 * @throws {TypeError} Якщо передано не масив.
 * @throws {Error} Якщо запис некоректний або підсумок завеликий
 * для точних обчислень. Повідомлення містить номер запису (з 1).
 *
 * @example
 * calculateBalance([
 *   { type: "income", amount: 0.3, category: "Інше", date: "2026-03-01" },
 *   { type: "expense", amount: 0.1, category: "Їжа", date: "2026-03-02" },
 * ]); // 0.2
 */
export function calculateBalance(transactions: unknown): number {
  const total = parseTransactions(transactions).reduce(
    (sum, item) => addKopiykas(sum, getSignedKopiykas(item), item.recordNumber),
    0,
  );
  return toHryvnias(total);
}

/**
 * Підсумовує доходи й витрати за категоріями для вказаного місяця.
 *
 * @param transactions - Масив записів із JSON. Перевіряються всі записи,
 * зокрема й ті, що не належать до вказаного місяця.
 * @param year - Рік, ціле число від 0 до 9999.
 * @param month - Місяць, ціле число від 1 (січень) до 12 (грудень).
 * @returns Map: категорія -> { income, expense } у гривнях.
 * Якщо записів за місяць немає, Map порожня.
 * @throws {RangeError} Якщо year або month поза допустимими межами.
 * @throws {TypeError} Якщо передано не масив.
 * @throws {Error} Якщо запис некоректний або підсумок завеликий
 * для точних обчислень. Повідомлення містить номер запису (з 1).
 *
 * @example
 * getMonthlySummary(
 *   [
 *     { type: "expense", amount: 0.1, category: "Їжа", date: "2026-03-01" },
 *     { type: "expense", amount: 0.2, category: "Їжа", date: "2026-03-31" },
 *     { type: "expense", amount: -0.05, category: "Їжа", date: "2026-03-31" },
 *     { type: "expense", amount: 500, category: "Їжа", date: "2025-03-10" },
 *   ],
 *   2026,
 *   3,
 * ); // Map { "Їжа" => { income: 0, expense: 0.25 } }
 */
export function getMonthlySummary(
  transactions: unknown,
  year: number,
  month: number,
): Map<string, CategoryTotals> {
  assertPeriod(year, month);

  const items = parseTransactions(transactions).filter((item) =>
    isInMonth(item, year, month),
  );

  return new Map(
    Array.from(groupByCategory(items), ([category, totals]) => [
      category,
      totalsToHryvnias(totals),
    ]),
  );
}
