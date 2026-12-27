# Сесії роботи з ШІ

Промпти й відповіді скопійовано без змін. Сесії 1–3 виконано окремо одна від одної в Claude Sonnet 5.6. Зміни в коді після них зробив агент Claude Code (Opus 5.6), їх перелічено в [ai-review.md](ai-review.md).

## Сесія 1. Code review

### Промпт

~~~~text
[РОЛЬ] Ти senior JavaScript/TypeScript розробник, який проводить code review.

[КОНТЕКСТ] Legacy-код навчального фінансового застосунку, тестів немає. Далі його перепишуть на TypeScript.

[ЗАВДАННЯ] Проведи code review цього коду:

```js
function calc(d) {
  var r = 0;
  for (var i = 0; i < d.length; i++) {
    if (d[i].type == 'income') { r = r + d[i].amount; }
    else { r = r - d[i].amount; }
  }
  return r;
}

function getSummary(data, m) {
  var result = {};
  for (var i = 0; i < data.length; i++) {
    var item = data[i];
    if (new Date(item.date).getMonth() == m) {
      if (!result[item.category]) { result[item.category] = 0; }
      result[item.category] += item.amount;
    }
  }
  return result;
}
```

[ФОРМАТ ВІДПОВІДІ] Нумерований список проблем. Для кожної: назва, серйозність (Critical / High / Medium / Low), у чому проблема, приклад вхідних даних, на якому вона проявляється, і рекомендація. Без повного переписаного коду.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
# Code review: `calc` та `getSummary`

Припускаю, що обидві функції працюють з одними й тими самими записами `{ type, amount, category, date }`.

### 1. Рядкові суми склеюються замість додавання
**Серйозність:** Critical
**Проблема:** якщо `amount` є рядком (з форми, CSV, API), `+` виконує конкатенацію. Це стосується обох функцій.
**Приклад:** `calc([{type:'income', amount:'100'}, {type:'income', amount:'200'}])` → `"0100200"` замість `300`.
**Рекомендація:** перетворювати й перевіряти суми на межі системи, а некоректні відхиляти з помилкою.

### 2. `getSummary` змішує доходи й витрати
**Серйозність:** Critical
**Проблема:** поле `type` ігнорується, тому всі суми в категорії додаються.
**Приклад:** дохід `1000` і витрата `300` в категорії `other` за один місяць → `1300`.
**Рекомендація:** визначити, що означає підсумок: тільки витрати, сальдо чи окремо доходи й витрати.

### 3. Рік не враховується
**Серйозність:** Critical
**Проблема:** порівнюється лише місяць, тому дані за різні роки зливаються.
**Приклад:** записи з датами `2025-03-10` та `2026-03-10` при `m = 2` потраплять в один підсумок.
**Рекомендація:** передавати рік разом із місяцем або фільтрувати за діапазоном дат.

### 4. `NaN` мовчки обнуляє накопичену суму категорії
**Серйозність:** Critical
**Проблема:** перевірка `!result[item.category]` істинна й для `NaN`, тому наступний запис починає підрахунок з нуля. Результат виглядає правдоподібно, але неправильний.
**Приклад:** суми `100`, `undefined`, `50` в одній категорії й місяці → `50`.
**Рекомендація:** валідувати `amount` через `Number.isFinite`, а наявність ключа перевіряти явно.

### 5. Будь-який `type`, крім `'income'`, вважається витратою
**Серйозність:** High
**Проблема:** помилки в даних і нові типи зменшують баланс.
**Приклад:** `calc([{type:'Income', amount:500}])` → `-500`.
**Рекомендація:** явно обробляти `income` та `expense`, на інші значення кидати помилку. У TypeScript використати union-тип і перевірку під час виконання.

### 6. Похибки дробової арифметики
**Серйозність:** High
**Проблема:** гроші рахуються у float.
**Приклад:** доходи `0.1` і `0.2`, витрата `0.3` → `5.551115123125783e-17` замість `0`.
**Рекомендація:** зберігати суми в копійках (цілих числах) або використовувати decimal-бібліотеку.

### 7. Місяць залежить від часового поясу
**Серйозність:** High
**Проблема:** рядок `YYYY-MM-DD` читається як північ UTC, а `getMonth()` повертає місцевий місяць.
**Приклад:** `date: '2026-03-01'` у поясі `America/New_York` дає лютий (`1`).
**Рекомендація:** визначити, чи це календарна дата, чи момент часу. Для календарної дати брати рік і місяць із рядка або послідовно використовувати UTC-методи.

### 8. Спеціальні назви категорій ламають об'єкт-словник
**Серйозність:** High
**Проблема:** `{}` успадковує властивості `Object.prototype`.
**Приклад:** `category: 'constructor'` дає рядок з кодом функції та приклеєною сумою. `category: '__proto__'` зникає з результату.
**Рекомендація:** використовувати `Map` або `Object.create(null)`.

### 9. Неочевидна нумерація місяців і нестроге порівняння
**Серйозність:** Medium
**Проблема:** `m` рахується з нуля, а `==` приводить типи.
**Приклад:** `m = 3` повертає квітень, а не березень. `m = ''` повертає січень.
**Рекомендація:** приймати число, явно задокументувати діапазон (краще 1–12) і порівнювати через `===`.

### 10. Некоректні дати не виявляються
**Серйозність:** Medium
**Проблема:** невалідні записи пропускаються або потрапляють не в той місяць.
**Приклад:** `'25.03.2026'` у V8 дає Invalid Date, і запис зникає. `'05.03.2026'` читається як 3 травня. `null` стає датою біля 1 січня 1970 року.
**Рекомендація:** приймати тільки ISO 8601 і перевіряти дату до обчислень.

### 11. Неясна угода про знак суми
**Серйозність:** Medium
**Проблема:** якщо витрати десь зберігаються від'ємними, віднімання змінить знак.
**Приклад:** `{type:'expense', amount:-50}` збільшує баланс на `50`.
**Рекомендація:** зафіксувати правило (наприклад, `amount >= 0`, напрям задає `type`). Повернення коштів описати окремо.

### 12. Немає перевірки вхідної структури
**Серйозність:** Medium
**Проблема:** частина помилок призводить до падіння, частина проходить непомітно.
**Приклад:** `calc(null)` або `calc([null])` кидає `TypeError`. `calc({})` повертає `0`. Запис без `category` потрапляє в ключ `"undefined"`, а `Food` і `food` стають різними категоріями.
**Рекомендація:** валідувати масив і записи, нормалізувати категорії.

### 13. Читабельність і підтримка
**Серйозність:** Low
**Проблема:** назви `calc`, `d`, `r`, `m` нічого не пояснюють, використано `var`, `==` та індексні цикли.
**Приклад:** з виклику `calc(x)` незрозуміло, що повертається баланс.
**Рекомендація:** змістовні назви, `const`/`let`, `===`, `for...of`.

## Що зробити перед переписуванням на TypeScript
1. **Написати тести**, які фіксують поточну поведінку.
2. **Узгодити правила** для пунктів 2, 3, 7 і 11, бо це рішення про бізнес-логіку.
3. **Виправляти баги окремими змінами**, щоб було видно, де поведінка змінилася навмисно.

Самі типи TypeScript не перевіряють дані з API, форм чи файлів, тому валідація під час виконання все одно потрібна.
~~~~

## Сесія 2. Рефакторинг і JSDoc

### Промпт

~~~~text
[РОЛЬ] Ти senior TypeScript розробник, який робить рефакторинг legacy-коду.

[КОНТЕКСТ] Навчальний фінансовий застосунок. Запис має поля type, amount (гривні, дробове число), category, date (рядок РРРР-ММ-ДД). Записи приходять із JSON, тому типів TypeScript для перевірки даних недостатньо. Оригінал:

```js
function calc(d) {
  var r = 0;
  for (var i = 0; i < d.length; i++) {
    if (d[i].type == 'income') { r = r + d[i].amount; }
    else { r = r - d[i].amount; }
  }
  return r;
}

function getSummary(data, m) {
  var result = {};
  for (var i = 0; i < data.length; i++) {
    var item = data[i];
    if (new Date(item.date).getMonth() == m) {
      if (!result[item.category]) { result[item.category] = 0; }
      result[item.category] += item.amount;
    }
  }
  return result;
}
```

[ЗАВДАННЯ] Перепиши обидві функції на TypeScript і розбий їх на менші чисті функції.

[ВИМОГИ]
- Назви: calculateBalance(transactions) та getMonthlySummary(transactions, year, month), month від 1 до 12.
- getMonthlySummary повертає Map: категорія -> { income, expense }, доходи й витрати окремо.
- Рік і місяць бери з рядка дати, без об'єкта Date у підсумку за місяць, щоб результат не залежав від часового поясу.
- Невідомий type, нечислова сума, неіснуюча дата, порожня категорія: зрозуміла помилка з номером запису.
- Похибки дробової арифметики не повинні потрапляти в результат.
- JSDoc українською для кожної експортованої функції, з @param, @returns, @throws і @example.

[ОБМЕЖЕННЯ]
- Від'ємна сума дозволена: це повернення коштів, як і в оригіналі.
- Формат вхідних даних не змінюй: суми залишаються в гривнях.
- Категорії не нормалізуй: «Їжа» та «їжа» різні, як і в оригіналі.
- Без сторонніх бібліотек. tsconfig: strict, noUncheckedIndexedAccess.

[ФОРМАТ ВІДПОВІДІ] Один файл finance.ts у блоці коду, після нього короткий список рішень, які варто перевірити вручну.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
```ts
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
```

**Що перевірити вручну**

Код я не компілював і не запускав. Для компіляції потрібен `target` не нижче ES2016 (через `includes`).

1. **Понад два знаки після коми** (`1.005`) дають помилку, а не тихе округлення. Артефакти на кшталт `0.30000000000000004` приймаються як `0.3`. Якщо в даних є дробові копійки, потрібно узгодити правило округлення.
2. **Один некоректний запис зупиняє весь розрахунок**, навіть якщо він з іншого місяця.
3. **Категорія лише з пробілів** вважається порожньою. Решта назв не змінюється: `"Їжа"` та `"Їжа "` будуть різними.
4. **Тип параметра `unknown`** відповідає тому, що дані приходять із JSON. Компілятор не підкаже про помилку у формі запису, її буде виявлено лише під час виконання.
5. **Відмінності від оригіналу**, які треба врахувати у викликах:
   - місяць тепер від 1 до 12, а не від 0 до 11;
   - додано фільтр за роком;
   - невідомий `type` більше не рахується як витрата;
   - замість об'єкта повертається `Map`, тому `JSON.stringify(result)` дасть `{}`. Для серіалізації використовуйте `Object.fromEntries(result)` (потрібен ES2019).
6. **Результати в гривнях** є звичайними `number`. Якщо додавати їх між собою поза модулем, похибки дробової арифметики можуть повернутися.
7. **Тести**, які варто написати: `2024-02-29` і `2025-02-29`, `2100-02-29`, суми `NaN`, `"100"` та `-50`, `month` 0 і 13, порожній масив.
~~~~

## Сесія 3. Тести

### Промпт

~~~~text
[РОЛЬ] Ти QA-інженер, який пише модульні тести на Jest.

[КОНТЕКСТ] Після рефакторингу є три файли в папці refactored/. Тести лежать у папці tests/.

refactored/types.ts
```ts
export type TransactionType = "income" | "expense";

export interface Transaction {
  type: TransactionType;
  /** Сума в гривнях, до двох знаків після коми. Від'ємна означає повернення коштів. */
  amount: number;
  category: string;
  /** Календарна дата РРРР-ММ-ДД. */
  date: string;
}

/** Доходи й витрати однієї категорії, у гривнях. */
export interface CategoryTotals {
  income: number;
  expense: number;
}
```

refactored/validation.ts
```ts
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
```

refactored/finance.ts
```ts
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
```

[ЗАВДАННЯ] Напиши тести для calculateBalance і getMonthlySummary.

[ВИМОГИ]
- граничні випадки: порожній масив, від'ємні суми, дробові суми;
- місяць і рік: той самий місяць різних років, перший і останній день місяця, високосний рік;
- категорії з назвами constructor і __proto__;
- некоректні дані: сума рядком, NaN, невідомий type, неіснуюча дата, не масив;
- вхідний масив не змінюється.

[ОБМЕЖЕННЯ]
- Jest 30, TypeScript strict; describe, it та expect глобальні, не імпортуй їх;
- назви тестів українською, один тест перевіряє одну поведінку;
- без моків і сторонніх бібліотек.

[ФОРМАТ ВІДПОВІДІ] Один файл tests/finance.test.ts у блоці коду, далі коротко: що тести не покривають.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
```ts
import { calculateBalance, getMonthlySummary } from "../refactored/finance";
import type { Transaction } from "../refactored/types";

const tx = (overrides: Partial<Transaction> = {}): Transaction => ({
  type: "expense",
  amount: 10,
  category: "Їжа",
  date: "2026-03-15",
  ...overrides,
});

/** Передає у функцію свідомо некоректні дані в обхід перевірки типів. */
const raw = (input: unknown): Transaction[] => input as Transaction[];

const invalidInputs: [name: string, input: unknown, message: string][] = [
  ["null замість масиву", null, "Очікується масив записів"],
  ["undefined замість масиву", undefined, "Очікується масив записів"],
  ["об'єкт замість масиву", { length: 0 }, "Очікується масив записів"],
  ["рядок замість масиву", "[]", "Очікується масив записів"],
  ["null замість запису", [null], "Запис №1: очікується об'єкт"],
  ["порожнє місце в масиві", new Array(1), "Запис №1: очікується об'єкт"],
  ["невідомий type", [{ ...tx(), type: "transfer" }], "невідомий type «transfer»"],
  ["type з великої літери", [{ ...tx(), type: "Income" }], "невідомий type «Income»"],
  ["суму рядком", [{ ...tx(), amount: "100" }], "отримано «100»"],
  ["суму NaN", [tx({ amount: NaN })], "отримано «NaN»"],
  ["нескінченну суму", [tx({ amount: Infinity })], "отримано «Infinity»"],
  ["суму з трьома знаками після коми", [tx({ amount: 1.005 })], "отримано «1.005»"],
  ["суму поза безпечним діапазоном", [tx({ amount: Number.MAX_SAFE_INTEGER })], "amount має бути числом"],
  ["порожню категорію", [tx({ category: "" })], "порожня category"],
  ["категорію з самих пробілів", [tx({ category: "   " })], "порожня category"],
  ["категорію не рядком", [{ ...tx(), category: 5 }], "порожня category"],
  ["30 лютого", [tx({ date: "2026-02-30" })], "отримано «2026-02-30»"],
  ["13-й місяць у даті", [tx({ date: "2026-13-01" })], "отримано «2026-13-01»"],
  ["29 лютого невисокосного року", [tx({ date: "2025-02-29" })], "отримано «2025-02-29»"],
  ["29 лютого 2100 року", [tx({ date: "2100-02-29" })], "отримано «2100-02-29»"],
  ["дату без провідного нуля", [tx({ date: "2026-3-01" })], "отримано «2026-3-01»"],
  ["дату з часом", [tx({ date: "2026-03-01T00:00:00Z" })], "date має бути датою"],
  ["дату не рядком", [{ ...tx(), date: 20260301 }], "отримано «20260301»"],
];

describe("calculateBalance", () => {
  describe("обчислення", () => {
    it("повертає 0 для порожнього масиву", () => {
      expect(calculateBalance([])).toBe(0);
    });

    it("віднімає витрати від доходів", () => {
      const data = [tx({ type: "income", amount: 100 }), tx({ amount: 30 })];

      expect(calculateBalance(data)).toBe(70);
    });

    it("повертає від'ємний баланс, коли витрати більші за доходи", () => {
      const data = [tx({ type: "income", amount: 100.1 }), tx({ amount: 200.25 })];

      expect(calculateBalance(data)).toBe(-100.15);
    });

    it("збільшує баланс на повернення витрати", () => {
      expect(calculateBalance([tx({ amount: -50 })])).toBe(50);
    });

    it("зменшує баланс на повернення доходу", () => {
      expect(calculateBalance([tx({ type: "income", amount: -50 })])).toBe(-50);
    });

    it("повертає 0, коли повернення повністю гасить витрату", () => {
      expect(calculateBalance([tx({ amount: 50 }), tx({ amount: -50 })])).toBe(0);
    });

    it("додає дробові суми без похибки", () => {
      const data = [tx({ type: "income", amount: 0.1 }), tx({ type: "income", amount: 0.2 })];

      expect(calculateBalance(data)).toBe(0.3);
    });

    it("не накопичує похибку на багатьох записах", () => {
      const data = Array.from({ length: 1000 }, () => tx({ type: "income", amount: 0.1 }));

      expect(calculateBalance(data)).toBe(100);
    });

    it("приймає суму з похибкою подання дробів", () => {
      expect(calculateBalance([tx({ type: "income", amount: 0.1 + 0.2 })])).toBe(0.3);
    });

    it("враховує категорії constructor і __proto__", () => {
      const data = [
        tx({ type: "income", amount: 100, category: "constructor" }),
        tx({ amount: 40, category: "__proto__" }),
      ];

      expect(calculateBalance(data)).toBe(60);
    });
  });

  describe("некоректні дані", () => {
    it.each(invalidInputs)("відхиляє %s", (_name, input, message) => {
      expect(() => calculateBalance(raw(input))).toThrow(message);
    });

    it("кидає саме TypeError", () => {
      expect(() => calculateBalance(raw(null))).toThrow(TypeError);
    });

    it("вказує номер некоректного запису, починаючи з 1", () => {
      const data = [tx(), tx({ amount: NaN })];

      expect(() => calculateBalance(data)).toThrow("Запис №2:");
    });
  });

  it("не змінює вхідний масив", () => {
    const makeData = () => [tx({ type: "income", amount: 0.3 }), tx({ amount: -0.1 })];
    const data = makeData();

    calculateBalance(data);

    expect(data).toStrictEqual(makeData());
  });
});

describe("getMonthlySummary", () => {
  describe("групування за категоріями", () => {
    it("повертає порожню Map для порожнього масиву", () => {
      expect(getMonthlySummary([], 2026, 3)).toEqual(new Map());
    });

    it("повертає порожню Map, коли за місяць немає записів", () => {
      expect(getMonthlySummary([tx()], 2026, 4)).toEqual(new Map());
    });

    it("окремо підсумовує доходи й витрати однієї категорії", () => {
      const data = [tx({ type: "income", amount: 100 }), tx({ amount: 30 }), tx({ amount: 20 })];

      expect(getMonthlySummary(data, 2026, 3).get("Їжа")).toEqual({ income: 100, expense: 50 });
    });

    it("не змішує різні категорії", () => {
      const data = [tx({ category: "Їжа", amount: 10 }), tx({ category: "Транспорт", amount: 20 })];

      expect(getMonthlySummary(data, 2026, 3)).toEqual(
        new Map([
          ["Їжа", { income: 0, expense: 10 }],
          ["Транспорт", { income: 0, expense: 20 }],
        ]),
      );
    });

    it("підсумовує дробові суми без похибки", () => {
      const data = [tx({ amount: 0.1 }), tx({ amount: 0.2 })];

      expect(getMonthlySummary(data, 2026, 3).get("Їжа")).toEqual({ income: 0, expense: 0.3 });
    });

    it("залишає від'ємний підсумок, коли повернення більші за витрати", () => {
      const data = [tx({ amount: 10 }), tx({ amount: -25.5 })];

      expect(getMonthlySummary(data, 2026, 3).get("Їжа")).toEqual({ income: 0, expense: -15.5 });
    });

    it.each(["constructor", "__proto__"])("обробляє %s як звичайну категорію", (category) => {
      const data = [tx({ category, amount: 10 }), tx({ category, amount: 5 })];

      expect(getMonthlySummary(data, 2026, 3)).toEqual(
        new Map([[category, { income: 0, expense: 15 }]]),
      );
    });
  });

  describe("місяць і рік", () => {
    it("не враховує той самий місяць іншого року", () => {
      const data = [
        tx({ amount: 1, date: "2025-03-15" }),
        tx({ amount: 2, date: "2026-03-15" }),
        tx({ amount: 4, date: "2027-03-15" }),
      ];

      expect(getMonthlySummary(data, 2026, 3).get("Їжа")).toEqual({ income: 0, expense: 2 });
    });

    it.each([
      ["перший день місяця", "2026-03-01", 3],
      ["останній день місяця", "2026-03-31", 3],
      ["перший день року", "2026-01-01", 1],
      ["останній день року", "2026-12-31", 12],
    ])("включає %s", (_name, date, month) => {
      expect(getMonthlySummary([tx({ date })], 2026, month).has("Їжа")).toBe(true);
    });

    it.each([
      ["останній день попереднього місяця", "2026-02-28"],
      ["перший день наступного місяця", "2026-04-01"],
    ])("не включає %s", (_name, date) => {
      expect(getMonthlySummary([tx({ date })], 2026, 3).size).toBe(0);
    });

    it.each([2024, 2000])("включає 29 лютого високосного %i року", (year) => {
      const data = [tx({ date: `${year}-02-29` })];

      expect(getMonthlySummary(data, year, 2).has("Їжа")).toBe(true);
    });

    it.each([0, 13, -1, 1.5, NaN])("відхиляє місяць %s", (month) => {
      expect(() => getMonthlySummary([], 2026, month)).toThrow(RangeError);
    });

    it.each([-1, 10000, 2026.5, NaN])("відхиляє рік %s", (year) => {
      expect(() => getMonthlySummary([], year, 3)).toThrow(RangeError);
    });
  });

  describe("некоректні дані", () => {
    it.each(invalidInputs)("відхиляє %s", (_name, input, message) => {
      expect(() => getMonthlySummary(raw(input), 2026, 3)).toThrow(message);
    });

    it("кидає саме TypeError", () => {
      expect(() => getMonthlySummary(raw(null), 2026, 3)).toThrow(TypeError);
    });

    it("перевіряє також записи інших місяців", () => {
      const data = [tx(), tx({ date: "2025-01-01", amount: NaN })];

      expect(() => getMonthlySummary(data, 2026, 3)).toThrow("Запис №2:");
    });
  });

  it("не змінює вхідний масив", () => {
    const makeData = () => [tx({ date: "2026-04-01" }), tx({ amount: -0.1 }), tx({ type: "income" })];
    const data = makeData();

    getMonthlySummary(data, 2026, 3);

    expect(data).toStrictEqual(makeData());
  });
});
```

**Чого тести не покривають** (я їх не запускав):

- **Переповнення суми.** Кожен запис перевіряється окремо, а загальна сума копійок ні. Два записи по 90 трильйонів гривень уже виходять за `Number.MAX_SAFE_INTEGER`, і помилки не буде.
- **Дуже великі суми з трьома знаками після коми.** Допуск у `isMoney` росте разом із сумою, тому на трильйонах гривень зайвий знак може пройти перевірку.
- **Схожі категорії.** `«Їжа»`, `«їжа»` та `«Їжа »` вважаються різними. Тести це не фіксують, бо з коду не видно, чи так задумано.
- **Порядок категорій у `Map`**, роки на межах діапазону (0 і 9999) та швидкодію на великих масивах.
- **`assertTransactions` напряму.** Вона перевіряється лише через дві публічні функції.

**Для запуску** потрібні Node.js 21 або новіший (через `Map.groupBy`), `"lib": ["ES2024"]` у `tsconfig.json`, `@types/jest` і налаштований трансформер TypeScript для Jest.
~~~~
