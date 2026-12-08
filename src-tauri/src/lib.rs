//! Floussi's Rust side.
//!
//! Module map:
//!   error.rs    — AppError, the single error type
//!   models.rs   — data types (Transaction, Category, …)
//!   store.rs    — loading/saving the JSON file + business rules
//!   reports.rs  — dashboard numbers and CSV export (pure functions)
//!   commands.rs — the functions React calls through `invoke()`

mod commands;
mod error;
mod models;
mod reports;
mod store;

use std::sync::Mutex;

use tauri::Manager;

use commands::AppState;
use store::Store;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // On Windows this is C:\Users\<you>\AppData\Roaming\com.floussi.app
            let data_file = app.path().app_data_dir()?.join("floussi-data.json");
            let store = Store::open(data_file)?;
            app.manage(AppState(Mutex::new(store)));
            Ok(())
        })
        // Every command React is allowed to call must be listed here.
        .invoke_handler(tauri::generate_handler![
            commands::list_transactions,
            commands::add_transaction,
            commands::update_transaction,
            commands::delete_transaction,
            commands::list_categories,
            commands::add_category,
            commands::update_category,
            commands::delete_category,
            commands::list_budgets,
            commands::set_budget,
            commands::get_dashboard,
            commands::get_settings,
            commands::update_settings,
            commands::get_data_path,
            commands::export_csv,
            commands::clear_transactions,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Floussi");
}
