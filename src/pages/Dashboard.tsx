import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MonthPicker } from "../components/MonthPicker";
import { TransactionRow } from "../components/TransactionRow";
import { api, errorMessage } from "../lib/api";
import { useApp } from "../lib/AppContext";
import { currentMonth, formatMoney, formatMoneyCompact, monthLabel } from "../lib/format";
import type { CategoryTotal, Dashboard as DashboardData } from "../lib/types";

export function Dashboard({ onSeeAll }: { onSeeAll: () => void }) {
  const { settings, dataVersion, openTransactionForm } = useApp();
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getDashboard(month)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [month, dataVersion]);

  const cur = settings.currency;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Overview</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>

      {error && <p className="banner error">{error}</p>}

      {data && (
        <>
          <section className="hero">
            <div className="hero-balance">
              <span className="hero-label">Left this month</span>
              <strong className={`hero-number ${data.balanceCents < 0 ? "negative" : ""}`}>
                {formatMoney(data.balanceCents, cur)}
              </strong>
              <Comparison now={data.expenseCents} before={data.prevExpenseCents} />
            </div>
            <dl className="hero-split">
              <div>
                <dt>
                  <i className="dot income" aria-hidden /> Came in
                </dt>
                <dd>{formatMoney(data.incomeCents, cur)}</dd>
              </div>
              <div>
                <dt>
                  <i className="dot expense" aria-hidden /> Went out
                </dt>
                <dd>{formatMoney(data.expenseCents, cur)}</dd>
              </div>
            </dl>
          </section>

          {data.transactionCount === 0 ? (
            <section className="panel empty">
              <h2>Nothing recorded for {monthLabel(month)}</h2>
              <p>Add your first expense or income and this page fills in on its own.</p>
              <button className="btn primary" onClick={() => openTransactionForm()}>
                Add transaction
              </button>
            </section>
          ) : (
            <div className="dash-grid">
              <section className="panel">
                <h2>Where it went</h2>
                <CategoryBreakdown items={data.expensesByCategory} currency={cur} />
              </section>

              <section className="panel">
                <h2>Last six months</h2>
                <TrendChart data={data} currency={cur} />
              </section>

              <section className="panel span-2">
                <div className="panel-head">
                  <h2>Latest</h2>
                  <button className="btn ghost small" onClick={onSeeAll}>
                    See all {data.transactionCount}
                  </button>
                </div>
                <ul className="tx-list">
                  {data.recent.map((tx) => (
                    <TransactionRow key={tx.id} tx={tx} />
                  ))}
                </ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** "12% more than last month" — only shown when last month had spending. */
function Comparison({ now, before }: { now: number; before: number }) {
  if (before === 0) return <span className="hero-note">First month with spending on record</span>;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <span className="hero-note">Spending is level with last month</span>;
  return (
    <span className="hero-note">
      You spent {Math.abs(pct)}% {pct > 0 ? "more" : "less"} than last month
    </span>
  );
}

function CategoryBreakdown({ items, currency }: { items: CategoryTotal[]; currency: string }) {
  if (items.length === 0) return <p className="muted">No expenses this month.</p>;
  // The longest bar is the biggest of spending or budget across all rows.
  const max = Math.max(...items.map((i) => Math.max(i.totalCents, i.budgetCents ?? 0)));

  return (
    <ul className="breakdown">
      {items.map((item) => {
        const over = item.budgetCents !== null && item.totalCents > item.budgetCents;
        return (
          <li key={item.categoryId}>
            <div className="breakdown-label">
              <span>
                <span aria-hidden>{item.icon}</span> {item.name}
              </span>
              <span className="breakdown-value">
                {formatMoney(item.totalCents, currency)}
                {item.budgetCents !== null && (
                  <span className={over ? "over" : "muted"}>
                    {" "}
                    of {formatMoney(item.budgetCents, currency)}
                  </span>
                )}
              </span>
            </div>
            <div className="bar-track" title={`${item.name}: ${formatMoney(item.totalCents, currency)}`}>
              <div
                className={`bar-fill ${over ? "over-fill" : ""}`}
                style={{ width: `${(item.totalCents / max) * 100}%`, background: over ? undefined : item.color }}
              />
              {item.budgetCents !== null && (
                <div className="bar-budget" style={{ left: `${(item.budgetCents / max) * 100}%` }} />
              )}
            </div>
            {over && (
              <p className="over-note">
                ⚠ Over budget by {formatMoney(item.totalCents - item.budgetCents!, currency)}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TrendChart({ data, currency }: { data: DashboardData; currency: string }) {
  const rows = data.trend.map((m) => ({
    month: monthLabel(m.month, "short"),
    Income: m.incomeCents,
    Expenses: m.expenseCents,
  }));

  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={rows} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-2)", fontSize: 12 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={78}
            tick={{ fill: "var(--ink-2)", fontSize: 12 }}
            tickFormatter={(v: number) => formatMoneyCompact(v, currency)}
          />
          <Tooltip
            cursor={{ fill: "var(--hover)" }}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: 10,
              color: "var(--ink)",
            }}
            formatter={(value) => formatMoney(Number(value), currency)}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            itemSorter={null}
            wrapperStyle={{ fontSize: 13 }}
            formatter={(value) => <span style={{ color: "var(--ink-2)" }}>{value}</span>}
          />
          <Bar dataKey="Income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="Expenses" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
