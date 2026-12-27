import { calculateBalance, getMonthlySummary } from "../refactored/finance";
import type { Transaction } from "../refactored/types";
import { calc, getSummary } from "./load-original";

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

    it("вважає «Їжа» та «їжа» різними категоріями, як і оригінал", () => {
      const data = [tx({ category: "Їжа" }), tx({ category: "їжа" })];

      expect([...getMonthlySummary(data, 2026, 3).keys()]).toEqual(["Їжа", "їжа"]);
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
    // Усі види помилок перевірено вище: обидві функції викликають assertTransactions
    it("відхиляє некоректний запис", () => {
      expect(() => getMonthlySummary(raw([{ ...tx(), amount: "100" }]), 2026, 3)).toThrow(TypeError);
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

describe("порівняння з оригіналом на коректних даних", () => {
  const data = [
    tx({ type: "income", amount: 20000, category: "Зарплата" }),
    tx({ amount: 350.5 }),
    tx({ amount: 120.25 }),
    tx({ amount: 45, category: "Транспорт" }),
    tx({ amount: 99, date: "2026-04-10" }),
  ];

  it("баланс не змінився", () => {
    expect(calculateBalance(data)).toBe(calc(data));
  });

  it("підсумок за місяць не змінився", () => {
    const sums = [...getMonthlySummary(data, 2026, 3)].map(([category, t]) => [category, t.income + t.expense]);

    // В оригіналі березень має номер 2
    expect(Object.fromEntries(sums)).toEqual(getSummary(data, 2));
  });
});
