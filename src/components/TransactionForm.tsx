import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/AppContext";
import { centsToInput, parseAmountToCents, todayIso } from "../lib/format";
import type { Transaction, TxKind } from "../lib/types";
import { Modal } from "./Modal";

/** Add or edit a transaction. Rendered once in App; opened via useApp(). */
export function TransactionForm({ editing }: { editing?: Transaction }) {
  const { categories, settings, closeTransactionForm, refresh, toast } = useApp();

  const [kind, setKind] = useState<TxKind>(editing?.kind ?? "expense");
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [date, setDate] = useState(editing?.date ?? todayIso());
  const [note, setNote] = useState(editing?.note ?? "");
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  // If the chosen category doesn't match the kind, fall back to the first one.
  const selectedCategory = options.some((c) => c.id === categoryId) ? categoryId : options[0]?.id ?? "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null) {
      setError("Enter an amount like 45 or 120.50");
      return;
    }
    if (!selectedCategory) {
      setError(`Create an ${kind} category first`);
      return;
    }
    const input = { amountCents, date, categoryId: selectedCategory, note, kind };
    setSaving(true);
    try {
      if (editing) {
        await api.updateTransaction(editing.id, input);
        toast("Transaction updated");
      } else {
        await api.addTransaction(input);
        toast(kind === "expense" ? "Expense added" : "Income added");
      }
      await refresh();
      closeTransactionForm();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? "Edit transaction" : "New transaction"} onClose={closeTransactionForm}>
      <form className="form" onSubmit={submit}>
        <div className="segmented" role="radiogroup" aria-label="Type">
          {(["expense", "income"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              className={kind === k ? `on ${k}` : ""}
              onClick={() => setKind(k)}
            >
              {k === "expense" ? "Expense" : "Income"}
            </button>
          ))}
        </div>

        <label className="field amount-field">
          <span>Amount</span>
          <div className="amount-input">
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError(null);
              }}
              autoFocus
            />
            <span className="currency">{settings.currency}</span>
          </div>
        </label>

        <div className="field">
          <span>Category</span>
          <div className="chip-grid">
            {options.map((c) => (
              <button
                type="button"
                key={c.id}
                className={`chip ${selectedCategory === c.id ? "on" : ""}`}
                style={{ "--chip": c.color } as CSSProperties}
                onClick={() => setCategoryId(c.id)}
                aria-pressed={selectedCategory === c.id}
              >
                <span aria-hidden>{c.icon}</span> {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Date</span>
            <input type="date" value={date} required onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field grow">
            <span>Note</span>
            <input
              placeholder={kind === "expense" ? "e.g. Marjane, petit taxi" : "e.g. October salary"}
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <footer className="form-actions">
          <button type="button" className="btn ghost" onClick={closeTransactionForm}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={saving}>
            {editing ? "Save changes" : kind === "expense" ? "Add expense" : "Add income"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
