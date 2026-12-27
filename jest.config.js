// Пояс із від'ємним зсувом: саме в ньому проявляється помилка оригіналу з датами
process.env.TZ = "America/New_York";

module.exports = {
  testMatch: ["<rootDir>/tests/**/*.test.ts"],
  transform: { "^.+\\.ts$": ["@swc/jest", { jsc: { parser: { syntax: "typescript" }, target: "es2023" } }] },
};
