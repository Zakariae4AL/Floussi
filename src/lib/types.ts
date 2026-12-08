// Mirrors the Rust types in src-tauri/src/models.rs and reports.rs.
// If you change a Rust struct, change the matching type here.

export type TxKind = "expense" | "income";

/** Money is always an integer number of cents, never a float. */
export type Cents = number;

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  kind: TxKind;
}

export interface Transaction {
  id: string;
  amountCents: Cents;
  /** "YYYY-MM-DD" */
  date: string;
  categoryId: string;
  note: string;
  kind: TxKind;
  createdAt: string;
}

export interface TransactionInput {
  amountCents: Cents;
  date: string;
  categoryId: string;
  note: string;
  kind: TxKind;
}

export interface CategoryInput {
  name: string;
  color: string;
  icon: string;
  kind: TxKind;
}

export interface TransactionFilter {
  /** "YYYY-MM" */
  month?: string | null;
  categoryId?: string | null;
  kind?: TxKind | null;
  search?: string | null;
}

export interface Budget {
  categoryId: string;
  limitCents: Cents;
}

export interface Settings {
  currency: string;
}

export interface CategoryTotal {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  totalCents: Cents;
  budgetCents: Cents | null;
}

export interface MonthTotal {
  month: string;
  incomeCents: Cents;
  expenseCents: Cents;
}

export interface Dashboard {
  month: string;
  incomeCents: Cents;
  expenseCents: Cents;
  balanceCents: Cents;
  prevExpenseCents: Cents;
  transactionCount: number;
  expensesByCategory: CategoryTotal[];
  trend: MonthTotal[];
  recent: Transaction[];
}
