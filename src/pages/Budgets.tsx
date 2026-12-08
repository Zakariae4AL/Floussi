import { useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/AppContext";
import { centsToInput, currentMonth, formatMoney, monthLabel, parseAmountToCents } from "../lib/format";
import type { Category } from "../lib/types";

export function Budgets() {
  const { categories, budgets, settings, dataVersion } = useApp();
  const [spent, setSpent] = useState<Record<string, number>>({});

  // This month's spending per category comes from the dashboard report.
  useEffect(() => {
    api
      .getDashboard(currentMonth())
      .then((d) => setSpent(Object.fromEntries(d.expensesByCategory.map((c) => [c.categoryId, c.totalCents]))))
      .catch(() => setSpent({}));
  }, [dataVersion]);

  const expenseCats = categories.filter((c) => c.kind === "expense");
  const totalBudget = budgets.reduce((s, b) => s + b.limitCents, 0);
  const totalSpentBudgeted = budgets.reduce((s, b) => s + (spent[b.categoryId] ?? 0), 0);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Budgets</h1>
        <span className="month-name">{monthLabel(currentMonth())}</span>
      </header>

      <p className="lede">
        Set a monthly limit for the categories you want to keep an eye on. Limits repeat every month, and the
        overview warns you when a category goes over.
      </p>

      {budgets.length > 0 && (
        <p className="summary-line">
          {formatMoney(totalSpentBudgeted, settings.currency)} spent of{" "}
          {formatMoney(totalBudget, settings.currency)} budgeted across {budgets.length}{" "}
          {budgets.length === 1 ? "category" : "categories"}
        </p>
      )}

      <section className="panel">
        <ul className="budget-list">
          {expenseCats.map((c) => (
            <BudgetRow
              key={c.id}
              category={c}
              limit={budgets.find((b) => b.categoryId === c.id)?.limitCents ?? null}
              spent={spent[c.id] ?? 0}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

function BudgetRow({ category, limit, spent }: { category: Category; limit: number | null; spent: number }) {
  const { settings, refresh, toast } = useApp();
  const [value, setValue] = useState(limit === null ? "" : centsToInput(limit));

  // Keep the input in sync if the budget changes elsewhere.
  useEffect(() => setValue(limit === null ? "" : centsToInput(limit)), [limit]);

  async function save() {
    const trimmed = value.trim();
    const cents = trimmed === "" ? null : parseAmountToCents(trimmed);
    if (trimmed !== "" && cents === null) {
      toast("Enter a budget like 1500 or 1500.00", "error");
      return;
    }
    if (cents === limit) return; // nothing changed
    try {
      await api.setBudget(category.id, cents);
      toast(cents === null ? `Removed the ${category.name} budget` : `${category.name} budget saved`);
      await refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  const pct = limit ? Math.min(100, (spent / limit) * 100) : 0;
  const over = limit !== null && spent > limit;

  return (
    <li className="budget-row">
      <span className="tx-icon" style={{ background: category.color }} aria-hidden>
        {category.icon}
      </span>
      <div className="budget-main">
        <div className="breakdown-label">
          <span>{category.name}</span>
          <span className={over ? "over" : "muted"}>
            {limit === null
              ? `${formatMoney(spent, settings.currency)} spent, no limit`
              : over
                ? `⚠ ${formatMoney(spent - limit, settings.currency)} over`
                : `${formatMoney(limit - spent, settings.currency)} left`}
          </span>
        </div>
        {limit !== null && (
          <div className="bar-track">
            <div className={`bar-fill ${over ? "over-fill" : ""}`} style={{ width: `${pct}%`, background: over ? undefined : category.color }} />
          </div>
        )}
      </div>
      <div className="budget-input amount-input">
        <input
          inputMode="decimal"
          placeholder="No limit"
          aria-label={`Monthly budget for ${category.name}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        <span className="currency">{settings.currency}</span>
      </div>
    </li>
  );
}
