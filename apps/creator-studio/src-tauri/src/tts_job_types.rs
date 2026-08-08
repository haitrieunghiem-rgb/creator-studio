use crate::tts_minimax::{MiniMaxAudio, MiniMaxSettings, MiniMaxTtsRequest};
use serde::Serialize;
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Waker;
use thiserror::Error;

pub const MAX_TTS_SCENES: usize = 120;

#[derive(Clone, Debug)]
pub struct TtsSceneInput {
    pub scene_id: String,
    pub narration: String,
}

#[derive(Clone, Debug)]
pub struct TtsJobInput {
    pub project_id: String,
    pub project_dir: PathBuf,
    pub expected_generation_input_hash: String,
    pub project_generation_input_hash: String,
    pub settings: MiniMaxSettings,
    pub scenes: Vec<TtsSceneInput>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct TtsSceneArtifact {
    pub scene_id: String,
    pub path: String,
    pub duration_sec: f64,
    pub sha256: String,
    pub generation_input_hash: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct TtsJobResult {
    pub artifacts: Vec<TtsSceneArtifact>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsJobEvent {
    pub sequence: u64,
    #[serde(flatten)]
    pub kind: TtsJobEventKind,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(
    tag = "type",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub enum TtsJobEventKind {
    Started {
        total_scenes: usize,
    },
    SceneSkipped {
        scene_id: String,
    },
    SceneStarted {
        scene_id: String,
    },
    CacheHit {
        scene_id: String,
    },
    CacheRejected {
        scene_id: String,
    },
    ProviderAttempt {
        scene_id: String,
        attempt: u8,
        max: u8,
    },
    DurationRetry {
        scene_id: String,
        attempt: u8,
        duration_ms: u64,
        max_expected_ms: u64,
    },
    SceneReady {
        scene_id: String,
    },
    Completed {
        artifact_count: usize,
    },
    Canceled,
    Failed {
        scene_id: Option<String>,
    },
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum TtsJobError {
    #[error("TTS job input không hợp lệ: {0}")]
    InvalidInput(&'static str),
    #[error("Project đã đổi sau khi TTS job được tạo")]
    StaleGeneration,
    #[error("Không mở được TTS cache của project")]
    CacheUnavailable,
    #[error("Không ghi được TTS cache của project")]
    CacheWriteFailed,
    #[error("TTS provider thất bại: {message}")]
    ProviderFailed { message: String },
    #[error("TTS job đã bị hủy")]
    Canceled,
}

pub type TtsSynthFuture<'a> =
    Pin<Box<dyn Future<Output = Result<MiniMaxAudio, String>> + Send + 'a>>;

pub trait TtsSynthesizer: Sync {
    fn synthesize<'a>(&'a self, request: &'a MiniMaxTtsRequest) -> TtsSynthFuture<'a>;
}

#[derive(Clone, Default)]
pub struct CancellationToken {
    inner: Arc<CancellationState>,
}

#[derive(Default)]
struct CancellationState {
    canceled: AtomicBool,
    waker: Mutex<Option<Waker>>,
}

impl CancellationToken {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn cancel(&self) {
        self.inner.canceled.store(true, Ordering::Release);
        if let Some(waker) = self.lock_waker().take() {
            waker.wake();
        }
    }

    pub fn is_canceled(&self) -> bool {
        self.inner.canceled.load(Ordering::Acquire)
    }

    pub(crate) fn register(&self, waker: &Waker) -> bool {
        if self.is_canceled() {
            return true;
        }
        *self.lock_waker() = Some(waker.clone());
        self.is_canceled()
    }

    fn lock_waker(&self) -> std::sync::MutexGuard<'_, Option<Waker>> {
        self.inner
            .waker
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}
