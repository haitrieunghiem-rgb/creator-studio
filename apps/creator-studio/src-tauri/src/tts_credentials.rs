use keyring::{Entry, Error as KeyringError};
use serde::Serialize;
use thiserror::Error;

pub const MINIMAX_SERVICE: &str = "io.github.haitrieunghiem.creatorstudio.minimax";
pub const MINIMAX_ACCOUNT: &str = "api-key-v1";
const MAX_API_KEY_BYTES: usize = 4_096;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum MiniMaxCredentialStatus {
    Configured,
    Missing,
    Unavailable,
}

#[derive(Debug, Error, Eq, PartialEq)]
pub enum MiniMaxCredentialError {
    #[error("MiniMax API key rỗng")]
    Empty,
    #[error("MiniMax API key vượt giới hạn an toàn")]
    TooLong,
    #[error("MiniMax API key chưa được cấu hình")]
    Missing,
    #[error("Không truy cập được kho thông tin xác thực của hệ điều hành")]
    Unavailable,
}

pub fn minimax_api_key_status() -> MiniMaxCredentialStatus {
    match load_minimax_api_key() {
        Ok(_) => MiniMaxCredentialStatus::Configured,
        Err(MiniMaxCredentialError::Missing) => MiniMaxCredentialStatus::Missing,
        Err(_) => MiniMaxCredentialStatus::Unavailable,
    }
}

pub fn set_minimax_api_key(value: &str) -> Result<(), MiniMaxCredentialError> {
    let secret = normalize_api_key(value);
    if secret.is_empty() {
        return Err(MiniMaxCredentialError::Empty);
    }
    if secret.len() > MAX_API_KEY_BYTES || secret.chars().count() > MAX_API_KEY_BYTES {
        return Err(MiniMaxCredentialError::TooLong);
    }
    credential_entry()?
        .set_password(&secret)
        .map_err(|_| MiniMaxCredentialError::Unavailable)
}

pub(crate) fn load_minimax_api_key() -> Result<String, MiniMaxCredentialError> {
    let raw = load_entry_value(credential_entry())?;
    let secret = normalize_api_key(&raw);
    if secret.is_empty() {
        return Err(MiniMaxCredentialError::Missing);
    }
    Ok(secret)
}

pub(crate) fn normalize_api_key(value: &str) -> String {
    let trimmed = value.trim();
    let without_scheme = trimmed
        .get(..7)
        .filter(|prefix| prefix.eq_ignore_ascii_case("Bearer "))
        .map(|_| &trimmed[7..])
        .unwrap_or(trimmed);
    without_scheme.trim().to_owned()
}

pub(crate) fn redact_secret(message: &str, secret: &str) -> String {
    if secret.is_empty() {
        return message.to_owned();
    }
    message.replace(secret, "[REDACTED]")
}

fn load_entry_value(
    entry: Result<Entry, MiniMaxCredentialError>,
) -> Result<String, MiniMaxCredentialError> {
    match entry?.get_password() {
        Ok(value) if !value.trim().is_empty() => Ok(value.trim().to_owned()),
        Ok(_) | Err(KeyringError::NoEntry) => Err(MiniMaxCredentialError::Missing),
        Err(_) => Err(MiniMaxCredentialError::Unavailable),
    }
}

fn credential_entry() -> Result<Entry, MiniMaxCredentialError> {
    Entry::new(MINIMAX_SERVICE, MINIMAX_ACCOUNT).map_err(|_| MiniMaxCredentialError::Unavailable)
}
