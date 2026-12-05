//! The bridge between React and Rust.
//!
//! Each `#[tauri::command]` function can be called from TypeScript with
//! `invoke("command_name", { args })`. Argument names are converted from
//! camelCase (TS) to snake_case (Rust) automatically. Returning
//! `Err(AppError)` rejects the promise in TypeScript with the error message.
//!
//! The `Store` is shared between all commands through Tauri's managed state.
//! Commands can run on several threads, so it's wrapped in a `Mutex`: only
//! one command can touch the data at a time.

use std::sync::{Mutex, MutexGuard};

use chrono::Local;
use tauri::{AppHandle, Manager, State};

use crate::error::{AppError, AppResult};
use crate::models::*;
use crate::reports::{self, Dashboard};
use crate::store::Store;

pub struct AppState(pub Mutex<Store>);

impl AppState {
    /// Locks the store. A "poisoned" mutex means another thread panicked
    /// while holding it; we report that instead of crashing.
    fn store(&self) -> AppResult<MutexGuard<'_, Store>> {
        self.0
            .lock()
            .map_err(|_| AppError::Internal("data store is unavailable".into()))
    }
}

// ----- Transactions --------------------------------------------------------

#[tauri::command]
pub fn list_transactions(
    state: State<'_, AppState>,
    filter: TransactionFilter,
) -> AppResult<Vec<Transaction>> {
    state.store()?.list_transactions(&filter)
}

#[tauri::command]
pub fn add_transaction(
    state: State<'_, AppState>,
    input: TransactionInput,
) -> AppResult<Transaction> {
    state.store()?.add_transaction(input)
}

#[tauri::command]
pub fn update_transaction(
    state: State<'_, AppState>,
    id: String,
    input: TransactionInput,
) -> AppResult<Transaction> {
    state.store()?.update_transaction(&id, input)
}

#[tauri::command]
pub fn delete_transaction(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.store()?.delete_transaction(&id)
}

// ----- Categories ----------------------------------------------------------

#[tauri::command]
pub fn list_categories(state: State<'_, AppState>) -> AppResult<Vec<Category>> {
    Ok(state.store()?.list_categories())
}

#[tauri::command]
pub fn add_category(state: State<'_, AppState>, input: CategoryInput) -> AppResult<Category> {
    state.store()?.add_category(input)
}

#[tauri::command]
pub fn update_category(
    state: State<'_, AppState>,
    id: String,
    input: CategoryInput,
) -> AppResult<Category> {
    state.store()?.update_category(&id, input)
}

#[tauri::command]
pub fn delete_category(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.store()?.delete_category(&id)
}

// ----- Budgets -------------------------------------------------------------

#[tauri::command]
pub fn list_budgets(state: State<'_, AppState>) -> AppResult<Vec<Budget>> {
    Ok(state.store()?.list_budgets())
}

/// `limitCents: null` from TypeScript removes the budget.
#[tauri::command]
pub fn set_budget(
    state: State<'_, AppState>,
    category_id: String,
    limit_cents: Option<Cents>,
) -> AppResult<()> {
    state.store()?.set_budget(&category_id, limit_cents)
}

// ----- Dashboard -----------------------------------------------------------

/// `month` is "YYYY-MM"; if omitted, the current month is used.
#[tauri::command]
pub fn get_dashboard(state: State<'_, AppState>, month: Option<String>) -> AppResult<Dashboard> {
    let month = match month {
        Some(m) => YearMonth::parse(&m)?,
        None => YearMonth::of(Local::now().date_naive()),
    };
    let store = state.store()?;
    Ok(reports::dashboard(store.data(), month))
}

// ----- Settings & data -----------------------------------------------------

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppResult<Settings> {
    Ok(state.store()?.settings())
}

#[tauri::command]
pub fn update_settings(state: State<'_, AppState>, settings: Settings) -> AppResult<Settings> {
    state.store()?.update_settings(settings)
}

/// Where the data file lives (shown in Settings so users can back it up).
#[tauri::command]
pub fn get_data_path(state: State<'_, AppState>) -> AppResult<String> {
    Ok(state.store()?.path().display().to_string())
}

/// Writes a CSV to the user's Downloads folder and returns the full path.
#[tauri::command]
pub fn export_csv(app: AppHandle, state: State<'_, AppState>) -> AppResult<String> {
    let csv = {
        // The lock is released at the end of this block, before the file I/O.
        let store = state.store()?;
        reports::export_csv(store.data())?
    };
    let dir = app
        .path()
        .download_dir()
        .map_err(|e| AppError::Internal(format!("can't find Downloads folder: {e}")))?;
    let file = dir.join(format!(
        "floussi-export-{}.csv",
        Local::now().format("%Y-%m-%d")
    ));
    std::fs::write(&file, csv)?;
    Ok(file.display().to_string())
}

#[tauri::command]
pub fn clear_transactions(state: State<'_, AppState>) -> AppResult<()> {
    state.store()?.clear_transactions()
}
