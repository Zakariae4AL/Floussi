# Floussi 💸

A personal expense tracker for the desktop, built with **Rust + Tauri 2** (backend) and **React + TypeScript** (UI).
Everything is stored locally on your computer: no account, no server.

**Features:** expenses & income · custom categories (emoji + color) · monthly overview with balance,
spending by category and a 6-month chart · monthly budgets with over-budget warnings ·
search & filters · CSV export (opens in Excel) · light & dark mode · press **N** anywhere to add a transaction.

![Adding an expense, searching transactions and checking budgets in Floussi](docs/demo.gif)

## Screenshots

| Overview | Overview (dark mode) |
|---|---|
| ![Monthly overview with balance, spending by category and a 6-month chart](docs/screenshots/overview-light.png) | ![The same overview in dark mode](docs/screenshots/overview-dark.png) |
| **Transactions** | **Add a transaction** (press N) |
| ![Transactions grouped by day with search and filters](docs/screenshots/transactions.png) | ![The new transaction form with amount, category chips and note](docs/screenshots/add-transaction.png) |
| **Budgets** | **Categories** |
| ![Monthly budgets with an over-budget warning](docs/screenshots/budgets.png) | ![Spending and income categories with emoji and colors](docs/screenshots/categories.png) |

*Screenshots use sample data.*

---

## 1. Set up Windows (one time)

1. **Microsoft C++ Build Tools**: download from https://visualstudio.microsoft.com/visual-cpp-build-tools/,
   then in the installer tick **"Desktop development with C++"**.
2. **WebView2**: already included in Windows 10 (recent) and Windows 11. Nothing to do.
3. **Rust**: install from https://rustup.rs (run `rustup-init.exe`, accept the defaults).
   Floussi needs Rust **1.82 or newer**; check with `rustc --version`, update with `rustup update`.
4. **Node.js** 20 or newer (LTS): https://nodejs.org

Restart your terminal after installing so the new commands are found.

## 2. Run it

```powershell
cd floussi
npm install          # first time only
npm run tauri dev    # opens the app with hot reload
```

The first `tauri dev` compiles all Rust dependencies and takes a few minutes. After that it starts in seconds.
Edits to React files reload instantly; edits to Rust files recompile and restart the app.

## 3. Build an installer

```powershell
npm run tauri build
```

The installers appear in `src-tauri\target\release\bundle\` (`msi\` and `nsis\`).
The standalone app is `src-tauri\target\release\floussi.exe`.

## 4. Run the tests

```powershell
cd src-tauri
cargo test           # 16 unit tests for storage, validation, reports and CSV
cargo clippy         # Rust's linter
```

---

## How it's built

```
React (src/)  ──invoke("add_transaction", {...})──▶  Rust (src-tauri/src/)  ──▶  floussi-data.json
              ◀────────── typed JSON result ────────
```

The UI never touches files directly. It calls Rust functions through Tauri's `invoke()`,
which works like calling an API endpoint without HTTP.

### Rust side: `src-tauri/src/`

| File | What it does | Rust ideas to look at |
|---|---|---|
| `main.rs` | Entry point, calls `run()` | `cfg_attr` for the Windows console |
| `lib.rs` | Creates the app, loads the store, registers commands | builder pattern, `Mutex`, managed state |
| `models.rs` | `Transaction`, `Category`, `Budget`, `YearMonth` | structs, enums, `serde` derives, `impl` blocks |
| `error.rs` | `AppError`, the one error type | `thiserror`, `Result<T, E>`, the `?` operator |
| `store.rs` | Loads/saves the JSON file, validation rules | ownership & borrowing, `&mut self`, iterators, `retain` |
| `reports.rs` | Dashboard numbers and CSV export | pure functions, `fold`, `HashMap`, lifetimes (`CsvRow<'a>`) |
| `commands.rs` | Functions React can call | `#[tauri::command]`, `State`, `MutexGuard` |

Each file has comments explaining the Rust concepts it uses. A good reading order is
`models.rs` → `error.rs` → `store.rs` → `reports.rs` → `commands.rs` → `lib.rs`.

### React side: `src/`

| File | What it does |
|---|---|
| `lib/types.ts` | TypeScript versions of the Rust structs |
| `lib/api.ts` | One typed function per Rust command |
| `lib/format.ts` | Money and date formatting; parses "12,50" → 1250 cents without floats |
| `lib/AppContext.tsx` | Shared state: settings, categories, budgets, toasts |
| `pages/` | Overview, Transactions, Budgets, Categories, Settings |
| `components/` | Transaction form, dialogs, month picker, list rows |

### Design decisions

- **Money is stored as integer cents** (`i64` in Rust, `number` in TS). `0.1 + 0.2 != 0.3` in floating point, so no floats touch money.
- **Rust owns all the rules.** Validation (positive amounts, valid categories, unique names) happens in `store.rs`, so the UI can't save bad data even if it has a bug.
- **Safe saving.** Each change writes a temp file and renames it over the old one, so a crash mid-save can't corrupt your data.
- **Categories with transactions can't be deleted**, so no transaction ever points at a missing category.

### Where your data lives

`C:\Users\<you>\AppData\Roaming\com.floussi.app\floussi-data.json`

The exact path is also shown in **Settings**. Copy that file to back up, or to move your data to another computer.

---

## Ideas for what to build next

Good exercises for learning more Rust, roughly in order of difficulty:

1. **Recurring transactions** (rent, subscriptions): a new struct, plus logic that creates the month's entries on startup.
2. **CSV import** from your bank's export: the `csv` crate with `serde::Deserialize`, and error handling per row.
3. **Multiple accounts** (cash, card, savings), with transfers between them.
4. **Switch storage to SQLite** with `sqlx` or `rusqlite`. Only `store.rs` needs to change; the commands and UI stay the same.
5. **Encrypt the data file** with a password (`aes-gcm` + `argon2` crates).
6. **Auto-update** with the official `tauri-plugin-updater`.
