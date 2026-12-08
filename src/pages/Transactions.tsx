import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { MonthPicker } from "../components/MonthPicker";
import { TransactionRow } from "../components/TransactionRow";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/AppContext";
import { currentMonth, dayLabel, formatMoney } from "../lib/format";
import type { Transaction, TxKind } from "../lib/types";

export function Transactions() {
  const { categories, settings, dataVersion, refresh, toast, openTransactionForm } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const [allTime, setAllTime] = useState(false);
  const [kind, setKind] = useState<TxKind | "">("");
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Transaction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);

  useEffect(() => {
    // Small delay so we don't query on every keystroke while searching.
    const t = setTimeout(() => {
      api
        .listTransactions({
          month: allTime ? null : month,
          kind: kind || null,
          categoryId: categoryId || null,
          search: search || null,
        })
        .then((list) => {
          setItems(list);
          setError(null);
        })
        .catch((e) => setError(errorMessage(e)));
    }, 150);
    return () => clearTimeout(t);
  }, [month, allTime, kind, categoryId, search, dataVersion]);

  // Group rows by day: [["2026-10-15", [...]], ...] (already newest first).
  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of items) {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    }
    return [...map.entries()];
  }, [items]);

  const totals = useMemo(
    () =>
      items.reduce(
        (acc, t) => {
          acc[t.kind] += t.amountCents;
          return acc;
        },
        { expense: 0, income: 0 },
      ),
    [items],
  );

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await api.deleteTransaction(toDelete.id);
      toast("Transaction deleted");
      await refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
    setToDelete(null);
  }

  const filtered = kind || categoryId || search;
  const cur = settings.currency;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Transactions</h1>
        {allTime ? (
          <span className="month-name">All time</span>
        ) : (
          <MonthPicker month={month} onChange={setMonth} />
        )}
      </header>

      <div className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Search notes and categories"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={kind} onChange={(e) => setKind(e.target.value as TxKind | "")} aria-label="Type">
          <option value="">Expenses and income</option>
          <option value="expense">Expenses only</option>
          <option value="income">Income only</option>
        </select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={allTime} onChange={(e) => setAllTime(e.target.checked)} />
          All time
        </label>
      </div>

      <p className="summary-line">
        {items.length} transaction{items.length === 1 ? "" : "s"},{" "}
        <span className="income-text">+{formatMoney(totals.income, cur)}</span> in,{" "}
        <span className="expense-text">−{formatMoney(totals.expense, cur)}</span> out
      </p>

      {error && <p className="banner error">{error}</p>}

      {items.length === 0 ? (
        <section className="panel empty">
          <h2>{filtered ? "No transactions match these filters" : "No transactions yet"}</h2>
          <p>
            {filtered
              ? "Try a different search or clear the filters."
              : "Record what you spend and earn, and it will show up here, grouped by day."}
          </p>
          {!filtered && (
            <button className="btn primary" onClick={() => openTransactionForm()}>
              Add transaction
            </button>
          )}
        </section>
      ) : (
        groups.map(([date, txs]) => {
          const dayOut = txs.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amountCents, 0);
          return (
            <section key={date} className="day-group">
              <h3 className="day-head">
                <span>{dayLabel(date)}</span>
                {dayOut > 0 && <span className="muted">−{formatMoney(dayOut, cur)}</span>}
              </h3>
              <ul className="tx-list panel">
                {txs.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} showDate={false} onDelete={setToDelete} />
                ))}
              </ul>
            </section>
          );
        })
      )}

      {toDelete && (
        <ConfirmDialog
          title="Delete transaction?"
          message={`${toDelete.note || "This transaction"} (${formatMoney(toDelete.amountCents, cur)}) will be removed for good.`}
          confirmLabel="Delete"
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
