// Shared app state: settings, categories, budgets, plus helpers every page uses
// (toasts, opening the transaction form, and a `dataVersion` counter that
// pages watch to reload after any change).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, errorMessage } from "./api";
import type { Budget, Category, Settings, Transaction } from "./types";

type Toast = { id: number; text: string; tone: "ok" | "error" };

interface AppContextValue {
  ready: boolean;
  loadError: string | null;
  settings: Settings;
  categories: Category[];
  budgets: Budget[];
  categoryById: (id: string) => Category | undefined;
  /** Increments after every change; use it as a useEffect dependency. */
  dataVersion: number;
  /** Reload categories/budgets/settings and bump dataVersion. */
  refresh: () => Promise<void>;
  toast: (text: string, tone?: Toast["tone"]) => void;
  toasts: Toast[];
  /** Open the add/edit transaction dialog. Pass a transaction to edit it. */
  openTransactionForm: (tx?: Transaction) => void;
  formState: { open: boolean; editing?: Transaction };
  closeTransactionForm: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>({ currency: "MAD" });
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [formState, setFormState] = useState<{ open: boolean; editing?: Transaction }>({
    open: false,
  });

  const refresh = useCallback(async () => {
    try {
      const [s, c, b] = await Promise.all([
        api.getSettings(),
        api.listCategories(),
        api.listBudgets(),
      ]);
      setSettings(s);
      setCategories(c);
      setBudgets(b);
      setDataVersion((v) => v + 1);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toast = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3000);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      loadError,
      settings,
      categories,
      budgets,
      categoryById: (id) => categories.find((c) => c.id === id),
      dataVersion,
      refresh,
      toast,
      toasts,
      openTransactionForm: (tx) => setFormState({ open: true, editing: tx }),
      formState,
      closeTransactionForm: () => setFormState({ open: false }),
    }),
    [ready, loadError, settings, categories, budgets, dataVersion, refresh, toast, toasts, formState],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}
