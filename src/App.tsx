import { useEffect, useState } from "react";
import { TransactionForm } from "./components/TransactionForm";
import { useApp } from "./lib/AppContext";
import { Budgets } from "./pages/Budgets";
import { Categories } from "./pages/Categories";
import { Dashboard } from "./pages/Dashboard";
import { SettingsPage } from "./pages/SettingsPage";
import { Transactions } from "./pages/Transactions";

type Page = "overview" | "transactions" | "budgets" | "categories" | "settings";

const NAV: { id: Page; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "transactions", label: "Transactions" },
  { id: "budgets", label: "Budgets" },
  { id: "categories", label: "Categories" },
  { id: "settings", label: "Settings" },
];

export default function App() {
  const { ready, loadError, toasts, formState, openTransactionForm } = useApp();
  const [page, setPage] = useState<Page>("overview");

  // Press "N" anywhere (outside a text field) to add a transaction.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if (!typing && !formState.open && e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        openTransactionForm();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [formState.open, openTransactionForm]);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            F
          </span>
          <span className="brand-name">Floussi</span>
        </div>

        <button className="add-btn" onClick={() => openTransactionForm()}>
          <span aria-hidden>+</span> Add transaction
          <kbd>N</kbd>
        </button>

        <nav>
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? "active" : ""}`}
              aria-current={page === item.id ? "page" : undefined}
              onClick={() => setPage(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="zellige" aria-hidden />
      </aside>

      <main className="content">
        {!ready ? (
          <p className="muted loading">Opening your accounts…</p>
        ) : loadError ? (
          <div className="page">
            <p className="banner error">Floussi couldn't read its data file: {loadError}</p>
          </div>
        ) : (
          <>
            {page === "overview" && <Dashboard onSeeAll={() => setPage("transactions")} />}
            {page === "transactions" && <Transactions />}
            {page === "budgets" && <Budgets />}
            {page === "categories" && <Categories />}
            {page === "settings" && <SettingsPage />}
          </>
        )}
      </main>

      {formState.open && <TransactionForm key={formState.editing?.id ?? "new"} editing={formState.editing} />}

      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
