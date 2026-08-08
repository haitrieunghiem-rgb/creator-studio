use crate::tts_job_types::CancellationToken;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard};
use thiserror::Error;

const MAX_ACTIVE_JOBS: usize = 32;
const MAX_PROJECT_ID_CHARS: usize = 160;

#[derive(Default)]
pub struct TtsJobRegistry {
    active: Mutex<HashMap<String, ActiveJob>>,
}

struct ActiveJob {
    request_id: String,
    token: CancellationToken,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(
    tag = "status",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub enum TtsJobStatus {
    Idle,
    Running { request_id: String },
}

impl TtsJobStatus {
    #[cfg(test)]
    pub fn request_id(&self) -> Option<&str> {
        match self {
            Self::Idle => None,
            Self::Running { request_id } => Some(request_id),
        }
    }
}

impl TtsJobRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn begin(
        &self,
        project_id: &str,
        request_id: &str,
    ) -> Result<TtsJobLease<'_>, TtsJobRegistryError> {
        let project_id = project_id.trim();
        let request_id = request_id.trim();
        if project_id.is_empty()
            || project_id.chars().count() > MAX_PROJECT_ID_CHARS
            || request_id.is_empty()
            || request_id.chars().count() > MAX_PROJECT_ID_CHARS
        {
            return Err(TtsJobRegistryError::InvalidProjectId);
        }
        let mut active = self.active();
        if active.contains_key(project_id) {
            return Err(TtsJobRegistryError::AlreadyRunning);
        }
        if active.len() >= MAX_ACTIVE_JOBS {
            return Err(TtsJobRegistryError::Capacity);
        }
        let token = CancellationToken::new();
        active.insert(
            project_id.to_owned(),
            ActiveJob {
                request_id: request_id.to_owned(),
                token: token.clone(),
            },
        );
        Ok(TtsJobLease {
            registry: self,
            project_id: project_id.to_owned(),
            request_id: request_id.to_owned(),
            token,
        })
    }

    pub fn cancel(&self, project_id: &str, request_id: &str) -> bool {
        let token = self
            .active()
            .get(project_id)
            .and_then(|job| (job.request_id == request_id).then(|| job.token.clone()));
        if let Some(token) = token {
            token.cancel();
            true
        } else {
            false
        }
    }

    pub fn status(&self, project_id: &str) -> TtsJobStatus {
        self.active()
            .get(project_id.trim())
            .map(|job| TtsJobStatus::Running {
                request_id: job.request_id.clone(),
            })
            .unwrap_or(TtsJobStatus::Idle)
    }

    fn active(&self) -> MutexGuard<'_, HashMap<String, ActiveJob>> {
        self.active
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

pub struct TtsJobLease<'a> {
    registry: &'a TtsJobRegistry,
    project_id: String,
    request_id: String,
    token: CancellationToken,
}

impl TtsJobLease<'_> {
    pub fn token(&self) -> &CancellationToken {
        &self.token
    }
}

impl Drop for TtsJobLease<'_> {
    fn drop(&mut self) {
        let mut active = self.registry.active();
        if active
            .get(&self.project_id)
            .is_some_and(|job| job.request_id == self.request_id)
        {
            active.remove(&self.project_id);
        }
    }
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum TtsJobRegistryError {
    #[error("projectId TTS không hợp lệ")]
    InvalidProjectId,
    #[error("Project đã có TTS job đang chạy")]
    AlreadyRunning,
    #[error("Số TTS job đang chạy đã đạt giới hạn")]
    Capacity,
}
