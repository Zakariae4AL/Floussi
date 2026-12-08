import { useApp } from "../lib/AppContext";
import { dayLabel, formatMoney } from "../lib/format";
import type { Transaction } from "../lib/types";

interface Props {
  tx: Transaction;
  onDelete?: (tx: Transaction) => void;
  showDate?: boolean;
}

/** One line in a transaction list. Clicking it opens the edit form. */
export function TransactionRow({ tx, onDelete, showDate = true }: Props) {
  const { categoryById, settings, openTransactionForm } = useApp();
  const cat = categoryById(tx.categoryId);
  const sign = tx.kind === "expense" ? "−" : "+";

  return (
    <li className="tx-row">
      <button className="tx-main" onClick={() => openTransactionForm(tx)} title="Edit">
        <span className="tx-icon" style={{ background: cat?.color ?? "#8d99ae" }} aria-hidden>
          {cat?.icon ?? "📦"}
        </span>
        <span className="tx-text">
          <span className="tx-title">{tx.note || cat?.name || "Unknown"}</span>
          <span className="tx-sub">
            {tx.note ? cat?.name : null}
            {tx.note && showDate ? ", " : null}
            {showDate ? dayLabel(tx.date) : null}
          </span>
        </span>
        <span className={`tx-amount ${tx.kind}`}>
          {sign}
          {formatMoney(tx.amountCents, settings.currency)}
        </span>
      </button>
      {onDelete && (
        <button className="icon-btn tx-delete" onClick={() => onDelete(tx)} aria-label="Delete transaction">
          🗑
        </button>
      )}
    </li>
  );
}
