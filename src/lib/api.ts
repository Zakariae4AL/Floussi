// Typed wrappers around Tauri's `invoke()`.
// Every function here calls one #[tauri::command] in src-tauri/src/commands.rs.
// Argument keys are camelCase here; Tauri maps them to snake_case in Rust.

import { invoke } from "@tauri-apps/api/core";
import type {
  Budget,
  Category,
  CategoryInput,
  Cents,
  Dashboard,
  Settings,
  Transaction,
  TransactionFilter,
  TransactionInput,
} from "./types";

export const api = {
  // Transactions
  listTransactions: (filter: TransactionFilter = {}) =>
    invoke<Transaction[]>("list_transactions", { filter }),
  addTransaction: (input: TransactionInput) =>
    invoke<Transaction>("add_transaction", { input }),
  updateTransaction: (id: string, input: TransactionInput) =>
    invoke<Transaction>("update_transaction", { id, input }),
  deleteTransaction: (id: string) => invoke<void>("delete_transaction", { id }),

  // Categories
  listCategories: () => invoke<Category[]>("list_categories"),
  addCategory: (input: CategoryInput) => invoke<Category>("add_category", { input }),
  updateCategory: (id: string, input: CategoryInput) =>
    invoke<Category>("update_category", { id, input }),
  deleteCategory: (id: string) => invoke<void>("delete_category", { id }),

  // Budgets
  listBudgets: () => invoke<Budget[]>("list_budgets"),
  setBudget: (categoryId: string, limitCents: Cents | null) =>
    invoke<void>("set_budget", { categoryId, limitCents }),

  // Dashboard
  getDashboard: (month?: string) => invoke<Dashboard>("get_dashboard", { month }),

  // Settings & data
  getSettings: () => invoke<Settings>("get_settings"),
  updateSettings: (settings: Settings) => invoke<Settings>("update_settings", { settings }),
  getDataPath: () => invoke<string>("get_data_path"),
  exportCsv: () => invoke<string>("export_csv"),
  clearTransactions: () => invoke<void>("clear_transactions"),
};

/** Rust errors arrive as plain strings; anything else gets a generic message. */
export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return "Something went wrong";
}
