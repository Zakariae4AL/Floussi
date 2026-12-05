//! Calculations for the dashboard, and CSV export.
//!
//! These are pure functions: they take `&AppData` (a read-only borrow) and
//! return new values. No mutation, no I/O — the easiest kind of code to test.

use std::collections::HashMap;

use serde::Serialize;

use crate::error::AppResult;
use crate::models::*;

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CategoryTotal {
    pub category_id: String,
    pub name: String,
    pub color: String,
    pub icon: String,
    pub total_cents: Cents,
    /// Monthly budget for this category, if one is set.
    pub budget_cents: Option<Cents>,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MonthTotal {
    pub month: String,
    pub income_cents: Cents,
    pub expense_cents: Cents,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Dashboard {
    pub month: String,
    pub income_cents: Cents,
    pub expense_cents: Cents,
    /// income - expenses (can be negative)
    pub balance_cents: Cents,
    /// Expenses of the previous month, to show "▲ 12% vs last month".
    pub prev_expense_cents: Cents,
    pub transaction_count: usize,
    /// Expense categories with spending this month, or with a budget; biggest first.
    pub expenses_by_category: Vec<CategoryTotal>,
    /// The selected month and the 5 before it, oldest first.
    pub trend: Vec<MonthTotal>,
    pub recent: Vec<Transaction>,
}

/// Sums income and expenses for every transaction in `month`.
fn month_totals(data: &AppData, month: YearMonth) -> (Cents, Cents) {
    data.transactions
        .iter()
        .filter(|t| month.contains(t.date))
        .fold((0, 0), |(income, expense), t| match t.kind {
            TxKind::Income => (income + t.amount_cents, expense),
            TxKind::Expense => (income, expense + t.amount_cents),
        })
}

pub fn dashboard(data: &AppData, month: YearMonth) -> Dashboard {
    let (income, expense) = month_totals(data, month);
    let (_, prev_expense) = month_totals(data, month.prev());

    // Spending per category this month.
    let mut per_category: HashMap<&str, Cents> = HashMap::new();
    for t in data
        .transactions
        .iter()
        .filter(|t| t.kind == TxKind::Expense && month.contains(t.date))
    {
        *per_category.entry(t.category_id.as_str()).or_insert(0) += t.amount_cents;
    }

    let budgets: HashMap<&str, Cents> = data
        .budgets
        .iter()
        .map(|b| (b.category_id.as_str(), b.limit_cents))
        .collect();

    let mut expenses_by_category: Vec<CategoryTotal> = data
        .categories
        .iter()
        .filter(|c| c.kind == TxKind::Expense)
        .filter_map(|c| {
            let total = per_category.get(c.id.as_str()).copied().unwrap_or(0);
            let budget = budgets.get(c.id.as_str()).copied();
            // Skip categories with no spending and no budget.
            if total == 0 && budget.is_none() {
                return None;
            }
            Some(CategoryTotal {
                category_id: c.id.clone(),
                name: c.name.clone(),
                color: c.color.clone(),
                icon: c.icon.clone(),
                total_cents: total,
                budget_cents: budget,
            })
        })
        .collect();
    expenses_by_category.sort_by_key(|c| std::cmp::Reverse(c.total_cents));

    // Six months, oldest first.
    let mut months = vec![month];
    for _ in 0..5 {
        let earliest = *months.last().unwrap();
        months.push(earliest.prev());
    }
    months.reverse();
    let trend = months
        .into_iter()
        .map(|m| {
            let (income_cents, expense_cents) = month_totals(data, m);
            MonthTotal {
                month: m.to_string(),
                income_cents,
                expense_cents,
            }
        })
        .collect();

    let mut in_month: Vec<&Transaction> = data
        .transactions
        .iter()
        .filter(|t| month.contains(t.date))
        .collect();
    in_month.sort_by(|a, b| b.date.cmp(&a.date).then(b.created_at.cmp(&a.created_at)));
    let transaction_count = in_month.len();
    let recent = in_month.into_iter().take(6).cloned().collect();

    Dashboard {
        month: month.to_string(),
        income_cents: income,
        expense_cents: expense,
        balance_cents: income - expense,
        prev_expense_cents: prev_expense,
        transaction_count,
        expenses_by_category,
        trend,
        recent,
    }
}

/// One row of the exported CSV file.
#[derive(Serialize)]
struct CsvRow<'a> {
    date: String,
    #[serde(rename = "type")]
    kind: &'a str,
    category: &'a str,
    amount: String,
    currency: &'a str,
    note: &'a str,
}

/// Builds a CSV of all transactions (oldest first) that opens fine in Excel.
pub fn export_csv(data: &AppData) -> AppResult<String> {
    let mut txs: Vec<&Transaction> = data.transactions.iter().collect();
    txs.sort_by(|a, b| a.date.cmp(&b.date).then(a.created_at.cmp(&b.created_at)));

    let mut writer = csv::Writer::from_writer(Vec::new());
    for t in txs {
        let category = data
            .categories
            .iter()
            .find(|c| c.id == t.category_id)
            .map(|c| c.name.as_str())
            .unwrap_or("(deleted)");
        writer.serialize(CsvRow {
            date: t.date.format("%Y-%m-%d").to_string(),
            kind: match t.kind {
                TxKind::Expense => "expense",
                TxKind::Income => "income",
            },
            category,
            amount: format!("{}.{:02}", t.amount_cents / 100, t.amount_cents % 100),
            currency: &data.settings.currency,
            note: &t.note,
        })?;
    }
    let bytes = writer
        .into_inner()
        .map_err(|e| crate::error::AppError::Internal(e.to_string()))?;
    // A UTF-8 BOM so Excel shows accents and emoji correctly.
    Ok(format!("\u{feff}{}", String::from_utf8_lossy(&bytes)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    fn tx(amount: Cents, date: &str, cat: &str, kind: TxKind) -> Transaction {
        Transaction {
            id: format!("{cat}-{date}-{amount}"),
            amount_cents: amount,
            date: NaiveDate::parse_from_str(date, "%Y-%m-%d").unwrap(),
            category_id: cat.into(),
            note: "note, with comma".into(),
            kind,
            created_at: format!("{date}T00:00:00Z"),
        }
    }

    fn sample() -> AppData {
        AppData {
            transactions: vec![
                tx(800000, "2026-10-01", "salary", TxKind::Income),
                tx(300000, "2026-10-02", "rent", TxKind::Expense),
                tx(45050, "2026-10-10", "groceries", TxKind::Expense),
                tx(12000, "2026-10-12", "groceries", TxKind::Expense),
                tx(20000, "2026-09-20", "food", TxKind::Expense),
                tx(9999, "2025-12-31", "food", TxKind::Expense), // outside the 6-month window
            ],
            budgets: vec![Budget {
                category_id: "health".into(),
                limit_cents: 50000,
            }],
            ..AppData::default()
        }
    }

    #[test]
    fn dashboard_totals() {
        let d = dashboard(&sample(), YearMonth::parse("2026-10").unwrap());
        assert_eq!(d.income_cents, 800000);
        assert_eq!(d.expense_cents, 357050);
        assert_eq!(d.balance_cents, 442950);
        assert_eq!(d.prev_expense_cents, 20000);
        assert_eq!(d.transaction_count, 4);
        assert_eq!(d.recent[0].category_id, "groceries");
    }

    #[test]
    fn dashboard_categories_sorted_and_include_budgets() {
        let d = dashboard(&sample(), YearMonth::parse("2026-10").unwrap());
        let ids: Vec<&str> = d
            .expenses_by_category
            .iter()
            .map(|c| c.category_id.as_str())
            .collect();
        // health has no spending but has a budget, so it's listed last
        assert_eq!(ids, vec!["rent", "groceries", "health"]);
        assert_eq!(d.expenses_by_category[1].total_cents, 57050);
    }

    #[test]
    fn trend_is_six_months_oldest_first() {
        let d = dashboard(&sample(), YearMonth::parse("2026-02").unwrap());
        let months: Vec<&str> = d.trend.iter().map(|m| m.month.as_str()).collect();
        assert_eq!(
            months,
            vec!["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]
        );
        assert_eq!(d.trend[3].expense_cents, 9999);
    }

    #[test]
    fn csv_export_quotes_and_formats() {
        let csv = export_csv(&sample()).unwrap();
        let mut lines = csv.lines();
        assert_eq!(
            lines.next().unwrap(),
            "\u{feff}date,type,category,amount,currency,note"
        );
        assert_eq!(
            lines.next().unwrap(),
            "2025-12-31,expense,Restaurants & Café,99.99,MAD,\"note, with comma\""
        );
        assert!(csv.contains("2026-10-10,expense,Groceries,450.50,MAD"));
    }
}
