//! Persistence + business rules.
//!
//! `Store` owns all the app data in memory and writes it to a JSON file after
//! every change. It knows nothing about Tauri, which keeps it easy to unit
//! test (see the tests at the bottom). Later you can swap the JSON file for
//! SQLite by changing only this module.

use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use crate::models::*;

/// Largest amount we accept: 1 billion (in currency units).
const MAX_AMOUNT_CENTS: Cents = 100_000_000_000;

pub struct Store {
    path: PathBuf,
    data: AppData,
}

impl Store {
    /// Loads the data file, or creates one with default categories on first run.
    pub fn open(path: impl Into<PathBuf>) -> AppResult<Self> {
        let path = path.into();
        let data = if path.exists() {
            let text = fs::read_to_string(&path)?;
            serde_json::from_str(&text)?
        } else {
            AppData::default()
        };
        let store = Store { path, data };
        store.save()?; // make sure the file (and its folder) exists
        Ok(store)
    }

    /// Read-only access to everything (used by reports and export).
    pub fn data(&self) -> &AppData {
        &self.data
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Writes to a temporary file first, then renames it over the real one.
    /// If the app crashes mid-write, the old file is still intact.
    fn save(&self) -> AppResult<()> {
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir)?;
        }
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, serde_json::to_string_pretty(&self.data)?)?;
        fs::rename(&tmp, &self.path)?;
        Ok(())
    }

    // ------------------------------------------------------------------
    // Transactions
    // ------------------------------------------------------------------

    /// Newest first. Applies every filter that is `Some`.
    pub fn list_transactions(&self, filter: &TransactionFilter) -> AppResult<Vec<Transaction>> {
        let month = filter.month.as_deref().map(YearMonth::parse).transpose()?;
        let search = filter
            .search
            .as_ref()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());

        let mut result: Vec<Transaction> = self
            .data
            .transactions
            .iter()
            .filter(|tx| month.is_none_or(|m| m.contains(tx.date)))
            .filter(|tx| filter.kind.is_none_or(|k| tx.kind == k))
            .filter(|tx| {
                filter
                    .category_id
                    .as_ref()
                    .is_none_or(|c| &tx.category_id == c)
            })
            .filter(|tx| match &search {
                None => true,
                Some(q) => {
                    let cat_name = self
                        .find_category(&tx.category_id)
                        .map(|c| c.name.to_lowercase())
                        .unwrap_or_default();
                    tx.note.to_lowercase().contains(q) || cat_name.contains(q)
                }
            })
            .cloned()
            .collect();

        result.sort_by(|a, b| b.date.cmp(&a.date).then(b.created_at.cmp(&a.created_at)));
        Ok(result)
    }

    pub fn add_transaction(&mut self, input: TransactionInput) -> AppResult<Transaction> {
        self.validate_transaction(&input)?;
        let tx = Transaction {
            id: Uuid::new_v4().to_string(),
            amount_cents: input.amount_cents,
            date: input.date,
            category_id: input.category_id,
            note: input.note.trim().to_string(),
            kind: input.kind,
            created_at: Utc::now().to_rfc3339(),
        };
        self.data.transactions.push(tx.clone());
        self.save()?;
        Ok(tx)
    }

    pub fn update_transaction(
        &mut self,
        id: &str,
        input: TransactionInput,
    ) -> AppResult<Transaction> {
        self.validate_transaction(&input)?;
        let tx = self
            .data
            .transactions
            .iter_mut()
            .find(|t| t.id == id)
            .ok_or_else(|| AppError::NotFound("Transaction".into()))?;

        tx.amount_cents = input.amount_cents;
        tx.date = input.date;
        tx.category_id = input.category_id;
        tx.note = input.note.trim().to_string();
        tx.kind = input.kind;
        let updated = tx.clone(); // clone before `self.save()` borrows self again
        self.save()?;
        Ok(updated)
    }

    pub fn delete_transaction(&mut self, id: &str) -> AppResult<()> {
        let before = self.data.transactions.len();
        self.data.transactions.retain(|t| t.id != id);
        if self.data.transactions.len() == before {
            return Err(AppError::NotFound("Transaction".into()));
        }
        self.save()
    }

    fn validate_transaction(&self, input: &TransactionInput) -> AppResult<()> {
        if input.amount_cents <= 0 {
            return Err(AppError::Validation(
                "Amount must be greater than zero".into(),
            ));
        }
        if input.amount_cents > MAX_AMOUNT_CENTS {
            return Err(AppError::Validation("Amount is too large".into()));
        }
        let category = self
            .find_category(&input.category_id)
            .ok_or_else(|| AppError::NotFound("Category".into()))?;
        if category.kind != input.kind {
            return Err(AppError::Validation(format!(
                "'{}' is an {} category",
                category.name,
                match category.kind {
                    TxKind::Expense => "expense",
                    TxKind::Income => "income",
                }
            )));
        }
        Ok(())
    }

    // ------------------------------------------------------------------
    // Categories
    // ------------------------------------------------------------------

    pub fn find_category(&self, id: &str) -> Option<&Category> {
        self.data.categories.iter().find(|c| c.id == id)
    }

    pub fn list_categories(&self) -> Vec<Category> {
        self.data.categories.clone()
    }

    pub fn add_category(&mut self, input: CategoryInput) -> AppResult<Category> {
        let input = self.validate_category(input, None)?;
        let category = Category {
            id: Uuid::new_v4().to_string(),
            name: input.name,
            color: input.color,
            icon: input.icon,
            kind: input.kind,
        };
        self.data.categories.push(category.clone());
        self.save()?;
        Ok(category)
    }

    pub fn update_category(&mut self, id: &str, input: CategoryInput) -> AppResult<Category> {
        let input = self.validate_category(input, Some(id))?;
        let in_use = self.data.transactions.iter().any(|t| t.category_id == id);

        let category = self
            .data
            .categories
            .iter_mut()
            .find(|c| c.id == id)
            .ok_or_else(|| AppError::NotFound("Category".into()))?;

        if in_use && category.kind != input.kind {
            return Err(AppError::Validation(
                "Can't change expense/income on a category that has transactions".into(),
            ));
        }
        category.name = input.name;
        category.color = input.color;
        category.icon = input.icon;
        category.kind = input.kind;
        let updated = category.clone();
        self.save()?;
        Ok(updated)
    }

    /// Refuses to delete a category that still has transactions, so no
    /// transaction ever points at a missing category.
    pub fn delete_category(&mut self, id: &str) -> AppResult<()> {
        let count = self
            .data
            .transactions
            .iter()
            .filter(|t| t.category_id == id)
            .count();
        if count > 0 {
            return Err(AppError::Validation(format!(
                "This category has {count} transaction(s). Move or delete them first."
            )));
        }
        let before = self.data.categories.len();
        self.data.categories.retain(|c| c.id != id);
        if self.data.categories.len() == before {
            return Err(AppError::NotFound("Category".into()));
        }
        self.data.budgets.retain(|b| b.category_id != id);
        self.save()
    }

    /// Trims and checks the input; `editing` is the id being edited (if any)
    /// so a category doesn't clash with its own name.
    fn validate_category(
        &self,
        mut input: CategoryInput,
        editing: Option<&str>,
    ) -> AppResult<CategoryInput> {
        input.name = input.name.trim().to_string();
        input.icon = input.icon.trim().to_string();
        if input.name.is_empty() {
            return Err(AppError::Validation("Category name is required".into()));
        }
        if input.name.chars().count() > 40 {
            return Err(AppError::Validation("Category name is too long".into()));
        }
        let duplicate =
            self.data.categories.iter().any(|c| {
                Some(c.id.as_str()) != editing && c.name.eq_ignore_ascii_case(&input.name)
            });
        if duplicate {
            return Err(AppError::Validation(format!(
                "A category named '{}' already exists",
                input.name
            )));
        }
        let is_hex = input.color.len() == 7
            && input.color.starts_with('#')
            && input.color[1..].chars().all(|c| c.is_ascii_hexdigit());
        if !is_hex {
            return Err(AppError::Validation("Color must look like #a1b2c3".into()));
        }
        if input.icon.is_empty() {
            input.icon = "📦".into();
        }
        Ok(input)
    }

    // ------------------------------------------------------------------
    // Budgets
    // ------------------------------------------------------------------

    pub fn list_budgets(&self) -> Vec<Budget> {
        self.data.budgets.clone()
    }

    /// `Some(limit)` sets/replaces the budget, `None` removes it.
    pub fn set_budget(&mut self, category_id: &str, limit_cents: Option<Cents>) -> AppResult<()> {
        let category = self
            .find_category(category_id)
            .ok_or_else(|| AppError::NotFound("Category".into()))?;
        if category.kind != TxKind::Expense {
            return Err(AppError::Validation(
                "Budgets only apply to expense categories".into(),
            ));
        }

        self.data.budgets.retain(|b| b.category_id != category_id);
        match limit_cents {
            Some(limit) if limit <= 0 => {
                return Err(AppError::Validation(
                    "Budget must be greater than zero".into(),
                ))
            }
            Some(limit) => self.data.budgets.push(Budget {
                category_id: category_id.to_string(),
                limit_cents: limit,
            }),
            None => {} // removed
        }
        self.save()
    }

    // ------------------------------------------------------------------
    // Settings
    // ------------------------------------------------------------------

    pub fn settings(&self) -> Settings {
        self.data.settings.clone()
    }

    pub fn update_settings(&mut self, settings: Settings) -> AppResult<Settings> {
        let currency = settings.currency.trim().to_uppercase();
        if currency.len() != 3 || !currency.chars().all(|c| c.is_ascii_alphabetic()) {
            return Err(AppError::Validation(
                "Currency must be a 3-letter code like MAD".into(),
            ));
        }
        self.data.settings = Settings { currency };
        self.save()?;
        Ok(self.data.settings.clone())
    }

    /// Wipes all transactions and budgets but keeps categories and settings.
    pub fn clear_transactions(&mut self) -> AppResult<()> {
        self.data.transactions.clear();
        self.save()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    /// Each test gets its own file in the OS temp folder.
    fn temp_store() -> Store {
        let path = std::env::temp_dir()
            .join(format!("floussi-test-{}", Uuid::new_v4()))
            .join("data.json");
        Store::open(path).unwrap()
    }

    fn expense(amount: Cents, date: &str, cat: &str, note: &str) -> TransactionInput {
        TransactionInput {
            amount_cents: amount,
            date: NaiveDate::parse_from_str(date, "%Y-%m-%d").unwrap(),
            category_id: cat.into(),
            note: note.into(),
            kind: TxKind::Expense,
        }
    }

    #[test]
    fn new_store_has_default_categories_and_file() {
        let store = temp_store();
        assert!(store.path().exists());
        assert!(store.find_category("groceries").is_some());
        assert_eq!(store.settings().currency, "MAD");
    }

    #[test]
    fn data_survives_reopen() {
        let mut store = temp_store();
        store
            .add_transaction(expense(4500, "2026-10-01", "groceries", "Marjane"))
            .unwrap();
        let path = store.path().to_path_buf();
        drop(store);

        let reopened = Store::open(path).unwrap();
        assert_eq!(reopened.data().transactions.len(), 1);
        assert_eq!(reopened.data().transactions[0].note, "Marjane");
    }

    #[test]
    fn rejects_bad_transactions() {
        let mut store = temp_store();
        assert!(store
            .add_transaction(expense(0, "2026-10-01", "groceries", ""))
            .is_err());
        assert!(store
            .add_transaction(expense(100, "2026-10-01", "nope", ""))
            .is_err());
        // "salary" is an income category
        assert!(store
            .add_transaction(expense(100, "2026-10-01", "salary", ""))
            .is_err());
    }

    #[test]
    fn filter_by_month_and_search_newest_first() {
        let mut store = temp_store();
        store
            .add_transaction(expense(1000, "2026-09-30", "food", "café"))
            .unwrap();
        store
            .add_transaction(expense(2000, "2026-10-02", "food", "tajine"))
            .unwrap();
        store
            .add_transaction(expense(3000, "2026-10-05", "transport", "petit taxi"))
            .unwrap();

        let oct = store
            .list_transactions(&TransactionFilter {
                month: Some("2026-10".into()),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(oct.len(), 2);
        assert_eq!(oct[0].note, "petit taxi"); // newest first

        let taxi = store
            .list_transactions(&TransactionFilter {
                search: Some("TAXI".into()),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(taxi.len(), 1);

        // search also matches the category name
        let restaurants = store
            .list_transactions(&TransactionFilter {
                search: Some("restaurant".into()),
                ..Default::default()
            })
            .unwrap();
        assert_eq!(restaurants.len(), 2);
    }

    #[test]
    fn update_and_delete_transaction() {
        let mut store = temp_store();
        let tx = store
            .add_transaction(expense(1000, "2026-10-01", "food", "a"))
            .unwrap();
        let updated = store
            .update_transaction(&tx.id, expense(1500, "2026-10-02", "food", "b"))
            .unwrap();
        assert_eq!(updated.amount_cents, 1500);
        assert_eq!(updated.created_at, tx.created_at);
        store.delete_transaction(&tx.id).unwrap();
        assert!(store.delete_transaction(&tx.id).is_err());
    }

    #[test]
    fn cannot_delete_category_in_use() {
        let mut store = temp_store();
        store
            .add_transaction(expense(1000, "2026-10-01", "food", ""))
            .unwrap();
        assert!(store.delete_category("food").is_err());
        store.delete_category("fun").unwrap();
        assert!(store.find_category("fun").is_none());
    }

    #[test]
    fn category_validation() {
        let mut store = temp_store();
        let mut input = CategoryInput {
            name: "  Coffee  ".into(),
            color: "#123abc".into(),
            icon: "☕".into(),
            kind: TxKind::Expense,
        };
        let cat = store.add_category(input.clone()).unwrap();
        assert_eq!(cat.name, "Coffee");
        assert!(store.add_category(input.clone()).is_err()); // duplicate name
        input.color = "red".into();
        assert!(store.update_category(&cat.id, input).is_err()); // bad color
    }

    #[test]
    fn budgets_set_replace_remove() {
        let mut store = temp_store();
        store.set_budget("food", Some(50000)).unwrap();
        store.set_budget("food", Some(60000)).unwrap();
        assert_eq!(
            store.list_budgets(),
            vec![Budget {
                category_id: "food".into(),
                limit_cents: 60000
            }]
        );
        store.set_budget("food", None).unwrap();
        assert!(store.list_budgets().is_empty());
        assert!(store.set_budget("salary", Some(100)).is_err());
    }

    #[test]
    fn settings_currency_is_normalized() {
        let mut store = temp_store();
        let s = store
            .update_settings(Settings {
                currency: " eur ".into(),
            })
            .unwrap();
        assert_eq!(s.currency, "EUR");
        assert!(store
            .update_settings(Settings {
                currency: "EURO".into()
            })
            .is_err());
    }
}
