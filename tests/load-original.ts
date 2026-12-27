import { readFileSync } from "node:fs";
import { join } from "node:path";

type LegacyFunction = (...args: unknown[]) => any;

// Файл original/calc.js не має експорту, а змінювати його не можна
const source = readFileSync(join(__dirname, "../original/calc.js"), "utf8");

export const { calc, getSummary } = new Function(
  `${source}; return { calc, getSummary };`,
)() as { calc: LegacyFunction; getSummary: LegacyFunction };
