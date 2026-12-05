//! One error type for the whole app.
//!
//! Rust has no exceptions: functions that can fail return `Result<T, AppError>`.
//! The `?` operator returns early with the error, and the `#[from]` attributes
//! below let `?` convert std/serde errors into `AppError` automatically.

use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("File error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Data file is corrupted: {0}")]
    Json(#[from] serde_json::Error),

    #[error("CSV error: {0}")]
    Csv(#[from] csv::Error),

    #[error("{0} not found")]
    NotFound(String),

    #[error("{0}")]
    Validation(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

/// Tauri sends command errors to the frontend as JSON, so the error must be
/// serializable. We send the human-readable message; in TypeScript the
/// rejected promise from `invoke()` will contain this string.
impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

/// Shorthand used everywhere: `AppResult<Transaction>` = `Result<Transaction, AppError>`.
pub type AppResult<T> = Result<T, AppError>;
