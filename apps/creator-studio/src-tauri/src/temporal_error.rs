use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum TemporalEvidenceError {
    #[error("Temporal evidence không hợp lệ: {0}")]
    Invalid(String),
    #[error("Không thể đọc temporal evidence tại {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
}

impl TemporalEvidenceError {
    pub fn io(path: impl Into<PathBuf>, source: std::io::Error) -> Self {
        Self::Io {
            path: path.into(),
            source,
        }
    }
}
