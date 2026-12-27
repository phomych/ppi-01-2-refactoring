import { readFileSync } from "node:fs";
import { join } from "node:path";

// Файл original/calc.js не має експорту, а змінювати його не можна
const source = readFileSync(join(__dirname, "../original/calc.js"), "utf8");
const { calc, getSummary } = new Function(`${source}; return { calc, getSummary };`)();

const expense = (amount: unknown, date: unknown = "2026-03-10", category = "їжа") => ({
  type: "expense",
  amount,
  category,
  date,
});
const income = (amount: unknown) => ({ ...expense(amount), type: "income" });

// Кожен тест фіксує помилку, яку знайшов ШІ: вона справді є в оригіналі
describe("оригінальний код: перевірка зауважень ШІ", () => {
  it("1: суми-рядки склеюються", () => {
    expect(calc([income("100"), income("200")])).toBe("0100200");
  });

  it("2: доходи й витрати однієї категорії додаються", () => {
    expect(getSummary([income(1000), expense(300)], 2)).toEqual({ їжа: 1300 });
  });

  it("3: той самий місяць різних років зливається", () => {
    expect(getSummary([expense(100), expense(50, "2025-03-10")], 2)).toEqual({ їжа: 150 });
  });

  it("4: після NaN підрахунок починається з нуля", () => {
    expect(getSummary([expense(100), expense(undefined), expense(50)], 2)).toEqual({ їжа: 50 });
  });

  it("5: невідомий type вважається витратою", () => {
    expect(calc([{ ...income(500), type: "Income" }])).toBe(-500);
  });

  it("6: накопичується похибка дробів", () => {
    expect(calc([income(0.1), income(0.2), expense(0.3)])).not.toBe(0);
  });

  it("7: у поясі America/New_York 1 березня потрапляє в лютий", () => {
    expect(new Date("2026-03-01").getMonth()).toBe(1);
    expect(getSummary([expense(5, "2026-03-01")], 1)).toEqual({ їжа: 5 });
  });

  it("8: категорія constructor дає текст функції, __proto__ зникає", () => {
    expect(typeof getSummary([expense(5, "2026-03-10", "constructor")], 2).constructor).toBe("string");
    expect(Object.keys(getSummary([expense(5, "2026-03-10", "__proto__")], 2))).toEqual([]);
  });

  it("9: місяці рахуються з нуля, порожній рядок означає січень", () => {
    expect(getSummary([expense(7, "2026-04-10")], 3)).toEqual({ їжа: 7 });
    expect(getSummary([expense(5, "2026-01-10")], "")).toEqual({ їжа: 5 });
  });

  it("10: дата ДД.ММ.РРРР зникає або потрапляє в інший місяць", () => {
    expect(getSummary([expense(5, "25.03.2026")], 2)).toEqual({});
    expect(getSummary([expense(5, "05.03.2026")], 4)).toEqual({ їжа: 5 });
  });

  it("11: від'ємна витрата збільшує баланс", () => {
    expect(calc([expense(-50)])).toBe(50);
  });

  it("12: замість масиву підходить будь-який об'єкт", () => {
    expect(calc({})).toBe(0);
    expect(() => calc(null)).toThrow(TypeError);
  });
});
