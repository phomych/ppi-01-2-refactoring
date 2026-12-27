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
