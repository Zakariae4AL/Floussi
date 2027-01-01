//! Data types shared between Rust and the React frontend.
//!
//! `#[derive(Serialize, Deserialize)]` (from serde) generates the JSON
//! conversion code for us. `rename_all = "camelCase"` makes Rust's
//! `amount_cents` appear as `amountCents` in TypeScript.
//! The matching TypeScript types live in `src/lib/types.ts`.

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

/// Money is always stored as an integer number of cents (centimes).
/// Never use f64 for money: 0.1 + 0.2 != 0.3 in floating point.
pub type Cents = i64;

/// Is money going out or coming in? An enum with `match` forces us to
/// handle both cases everywhere.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum TxKind {
    Expense,
    Income,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    /// Hex color like "#e76f51", used in charts.
    pub color: String,
    /// An emoji shown next to the name.
    pub icon: String,
    pub kind: TxKind,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: String,
    /// Always positive. Whether it's spent or earned comes from `kind`.
    pub amount_cents: Cents,
    /// Serialized as "2026-10-15".
    pub date: NaiveDate,
    pub category_id: String,
    pub note: String,
    pub kind: TxKind,
    /// RFC 3339 timestamp, used to sort same-day transactions.
    pub created_at: String,
}

/// A monthly spending limit for one expense category.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Budget {
    pub category_id: String,
    pub limit_cents: Cents,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    /// ISO 4217 code, e.g. "MAD", "EUR", "USD".
    pub currency: String,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            currency: "MAD".to_string(),
        }
    }
}

/// Everything Floussi stores. This whole struct is saved as one JSON file.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppData {
    /// Bump this when the file format changes, so old files can be migrated.
    pub version: u32,
    #[serde(default)]
    pub settings: Settings,
    #[serde(default)]
    pub categories: Vec<Category>,
    #[serde(default)]
    pub transactions: Vec<Transaction>,
    #[serde(default)]
    pub budgets: Vec<Budget>,
}

impl Default for AppData {
    /// A fresh install starts with a useful set of categories.
    fn default() -> Self {
        use TxKind::*;
        let defaults: [(&str, &str, &str, &str, TxKind); 12] = [
            ("groceries", "Groceries", "#2a9d8f", "🛒", Expense),
            ("food", "Restaurants & Café", "#e76f51", "🍽️", Expense),
            ("transport", "Transport", "#457b9d", "🚕", Expense),
            ("rent", "Rent", "#6d597a", "🏠", Expense),
            ("bills", "Bills & Internet", "#f4a261", "💡", Expense),
            ("health", "Health", "#e63946", "💊", Expense),
            ("shopping", "Shopping", "#b5838d", "🛍️", Expense),
            ("fun", "Entertainment", "#8338ec", "🎬", Expense),
            ("other", "Other", "#8d99ae", "📦", Expense),
            ("salary", "Salary", "#2b9348", "💼", Income),
            ("freelance", "Freelance", "#55a630", "💻", Income),
            ("gift", "Gifts", "#80b918", "🎁", Income),
        ];
        AppData {
            version: 1,
            settings: Settings::default(),
            categories: defaults
                .iter()
                .map(|(id, name, color, icon, kind)| Category {
                    id: id.to_string(),
                    name: name.to_string(),
                    color: color.to_string(),
                    icon: icon.to_string(),
                    kind: *kind,
                })
                .collect(),
            transactions: Vec::new(),
            budgets: Vec::new(),
        }
    }
}

// ---------------------------------------------------------------------------
// Inputs coming from the frontend (no id / createdAt: the backend sets those).
// ---------------------------------------------------------------------------

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TransactionInput {
    pub amount_cents: Cents,
    pub date: NaiveDate,
    pub category_id: String,
    #[serde(default)]
    pub note: String,
    pub kind: TxKind,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CategoryInput {
    pub name: String,
    pub color: String,
    pub icon: String,
    pub kind: TxKind,
}

/// All fields are optional: `None` means "don't filter on this".
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct TransactionFilter {
    /// "2026-10"
    pub month: Option<String>,
    pub category_id: Option<String>,
    pub kind: Option<TxKind>,
    pub search: Option<String>,
}

// ---------------------------------------------------------------------------
// YearMonth: a tiny value type for "2026-10".
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct YearMonth {
    pub year: i32,
    pub month: u32, // 1..=12
}

impl YearMonth {
    pub fn of(date: NaiveDate) -> Self {
        YearMonth {
            year: date.year(),
            month: date.month(),
        }
    }

    /// Parses "2026-10". Returns a Validation error for anything else.
    pub fn parse(s: &str) -> AppResult<Self> {
        let bad = || AppError::Validation(format!("Invalid month '{s}', expected YYYY-MM"));
        let (y, m) = s.split_once('-').ok_or_else(bad)?;
        let year: i32 = y.parse().map_err(|_| bad())?;
        let month: u32 = m.parse().map_err(|_| bad())?;
        if !(1..=12).contains(&month) {
            return Err(bad());
        }
        Ok(YearMonth { year, month })
    }

    /// The month before this one (January → previous December).
    pub fn prev(self) -> Self {
        if self.month == 1 {
            YearMonth {
                year: self.year - 1,
                month: 12,
            }
        } else {
            YearMonth {
                year: self.year,
                month: self.month - 1,
            }
        }
    }

    pub fn contains(self, date: NaiveDate) -> bool {
        YearMonth::of(date) == self
    }
}

impl std::fmt::Display for YearMonth {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:04}-{:02}", self.year, self.month)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn year_month_parse_and_display() {
        let ym = YearMonth::parse("2026-03").unwrap();
        assert_eq!(
            ym,
            YearMonth {
                year: 2026,
                month: 3
            }
        );
        assert_eq!(ym.to_string(), "2026-03");
        assert!(YearMonth::parse("2026-13").is_err());
        assert!(YearMonth::parse("hello").is_err());
    }

    #[test]
    fn year_month_prev_wraps_year() {
        let jan = YearMonth {
            year: 2026,
            month: 1,
        };
        assert_eq!(
            jan.prev(),
            YearMonth {
                year: 2025,
                month: 12
            }
        );
    }

    #[test]
    fn json_uses_camel_case() {
        let tx = Transaction {
            id: "1".into(),
            amount_cents: 1250,
            date: NaiveDate::from_ymd_opt(2026, 10, 15).unwrap(),
            category_id: "food".into(),
            note: "tajine".into(),
            kind: TxKind::Expense,
            created_at: "2026-10-15T12:00:00Z".into(),
        };
        let json = serde_json::to_string(&tx).unwrap();
        assert!(json.contains("\"amountCents\":1250"));
        assert!(json.contains("\"date\":\"2026-10-15\""));
        assert!(json.contains("\"kind\":\"expense\""));
    }
}
