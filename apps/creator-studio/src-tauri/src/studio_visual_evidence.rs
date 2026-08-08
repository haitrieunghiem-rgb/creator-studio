use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use thiserror::Error;
use uuid::Uuid;

#[path = "studio_visual_evidence_state.rs"]
mod state;
#[path = "studio_visual_evidence_support.rs"]
mod support;
pub(crate) use support::checked_session_total;
use support::{
    build_prompt_manifest, ensure_child_dir, invalid_state, now_ms, ordered_complete_frames,
    reverify_fixed_frames, safe_existing_dir, sha256_hex, validate_binding, validate_frame_input,
    validate_frame_jpeg, write_fixed_slot,
};

pub const MAX_FRAMES_PER_PHASE: usize = 4;
pub const MAX_FRAME_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_SESSION_BYTES: usize = 12 * 1024 * 1024;
const MAX_EDGE_PIXELS: u16 = 1280;
const MIN_EDGE_PIXELS: u16 = 64;
const MAX_FRAME_PIXELS: usize = 1280 * 1280;
const STORE_DIR: &str = "studio-visual-evidence";
const CURRENT_DIR: &str = "current";

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VisualEvidenceBegin {
    pub project_id: String,
    pub expected_revision: u64,
    pub current_input_hash: String,
    pub studio_project_id: String,
    pub studio_scene_id: String,
    pub before_snapshot_hash: String,
    pub after_snapshot_hash: String,
    pub timestamps_ms: Vec<u64>,
    pub expected_width: u16,
    pub expected_height: u16,
}

pub type VisualEvidenceBinding = VisualEvidenceBegin;

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum EvidencePhase {
    Before,
    After,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VisualEvidenceFrameInput {
    pub evidence_id: String,
    pub phase: EvidencePhase,
    pub index: u8,
    pub timestamp_ms: u64,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StartedVisualEvidence {
    pub evidence_id: String,
    pub binding: VisualEvidenceBinding,
    pub started_at_ms: u128,
}

#[derive(Clone, Debug)]
pub struct VisualEvidenceFrameReceipt {
    pub phase: EvidencePhase,
    pub index: u8,
    pub timestamp_ms: u64,
    pub byte_length: usize,
    pub sha256: String,
    pub width: u16,
    pub height: u16,
    path: PathBuf,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub enum VerificationBasis {
    #[serde(rename = "app-stamped-rendered-frame-evidence")]
    AppStampedRenderedFrames,
}

#[derive(Debug)]
pub struct EvidenceBundle {
    pub evidence_id: String,
    pub binding: VisualEvidenceBinding,
    pub started_at_ms: u128,
    pub consumed_at_ms: u128,
    pub verification_basis: VerificationBasis,
    pub frames: Vec<VisualEvidenceFrameReceipt>,
    prompt_manifest: String,
}

impl EvidenceBundle {
    pub fn image_paths(&self) -> Vec<PathBuf> {
        self.frames.iter().map(|frame| frame.path.clone()).collect()
    }

    pub fn prompt_manifest(&self) -> &str {
        &self.prompt_manifest
    }
}

#[derive(Debug, Error)]
pub enum VisualEvidenceError {
    #[error("Visual evidence không hợp lệ: {0}")]
    Invalid(String),
    #[error("Visual evidence state không hợp lệ: {0}")]
    State(String),
    #[error("Không thể truy cập visual evidence tại {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
    #[error("Visual evidence state lock bị poison")]
    LockPoisoned,
}

#[derive(Clone, Debug)]
struct ActiveSession {
    evidence_id: String,
    binding: VisualEvidenceBinding,
    started_at_ms: u128,
    frames: Vec<VisualEvidenceFrameReceipt>,
    total_bytes: usize,
}

#[derive(Debug, Default)]
enum SessionState {
    #[default]
    Empty,
    Active(ActiveSession),
    Consumed {
        evidence_id: String,
    },
}

#[derive(Debug)]
pub struct VisualEvidenceStore {
    current_dir: PathBuf,
    state: Mutex<SessionState>,
}

impl VisualEvidenceStore {
    pub fn new(app_data_root: impl AsRef<Path>) -> Result<Self, VisualEvidenceError> {
        let app_data_root = app_data_root.as_ref();
        let canonical_app_data = safe_existing_dir(app_data_root, None)?;
        let store_dir = ensure_child_dir(&app_data_root.join(STORE_DIR), &canonical_app_data)?;
        let current_dir = ensure_child_dir(&store_dir.join(CURRENT_DIR), &store_dir)?;
        Ok(Self {
            current_dir,
            state: Mutex::new(SessionState::Empty),
        })
    }

    pub fn begin(
        &self,
        binding: VisualEvidenceBegin,
    ) -> Result<StartedVisualEvidence, VisualEvidenceError> {
        validate_binding(&binding)?;
        let mut state = self.lock_state()?;
        if !matches!(*state, SessionState::Empty) {
            return Err(invalid_state(
                "đã có session active hoặc consumed chưa release",
            ));
        }
        let evidence_id = Uuid::new_v4().to_string();
        let started_at_ms = now_ms()?;
        *state = SessionState::Active(ActiveSession {
            evidence_id: evidence_id.clone(),
            binding: binding.clone(),
            started_at_ms,
            frames: Vec::with_capacity(binding.timestamps_ms.len() * 2),
            total_bytes: 0,
        });
        Ok(StartedVisualEvidence {
            evidence_id,
            binding,
            started_at_ms,
        })
    }

    pub fn put_frame(
        &self,
        input: VisualEvidenceFrameInput,
        bytes: &[u8],
    ) -> Result<VisualEvidenceFrameReceipt, VisualEvidenceError> {
        let mut state = self.lock_state()?;
        let SessionState::Active(active) = &mut *state else {
            return Err(invalid_state("không có session active để nhận frame"));
        };
        validate_frame_input(active, &input)?;
        if active
            .frames
            .iter()
            .any(|frame| frame.phase == input.phase && frame.index == input.index)
        {
            return Err(VisualEvidenceError::Invalid(
                "slot frame đã được ghi trong session này".to_owned(),
            ));
        }
        let (width, height) = validate_frame_jpeg(bytes)?;
        if (width, height)
            != (
                active.binding.expected_width,
                active.binding.expected_height,
            )
        {
            return Err(VisualEvidenceError::Invalid(format!(
                "JPEG frame {width}x{height} không khớp kích thước app-stamped {}x{}",
                active.binding.expected_width, active.binding.expected_height
            )));
        }
        let next_total = checked_session_total(active.total_bytes, bytes.len())?;
        let path = self.slot_path(input.phase, input.index);
        write_fixed_slot(&path, bytes, &self.current_dir)?;
        let receipt = VisualEvidenceFrameReceipt {
            phase: input.phase,
            index: input.index,
            timestamp_ms: input.timestamp_ms,
            byte_length: bytes.len(),
            sha256: sha256_hex(bytes),
            width,
            height,
            path,
        };
        active.total_bytes = next_total;
        active.frames.push(receipt.clone());
        Ok(receipt)
    }

    pub fn consume(&self, evidence_id: &str) -> Result<EvidenceBundle, VisualEvidenceError> {
        let mut state = self.lock_state()?;
        let active = match &*state {
            SessionState::Active(active) if active.evidence_id == evidence_id => active.clone(),
            SessionState::Active(_) => {
                return Err(invalid_state("evidence id không khớp session active"));
            }
            _ => {
                return Err(invalid_state("không có session active để consume"));
            }
        };
        let frames = ordered_complete_frames(&active)?;
        reverify_fixed_frames(&frames, &self.current_dir)?;
        let consumed_at_ms = now_ms()?;
        let prompt_manifest = build_prompt_manifest(&active, &frames, consumed_at_ms)?;
        *state = SessionState::Consumed {
            evidence_id: evidence_id.to_owned(),
        };
        Ok(EvidenceBundle {
            evidence_id: evidence_id.to_owned(),
            binding: active.binding,
            started_at_ms: active.started_at_ms,
            consumed_at_ms,
            verification_basis: VerificationBasis::AppStampedRenderedFrames,
            frames,
            prompt_manifest,
        })
    }

    fn lock_state(&self) -> Result<MutexGuard<'_, SessionState>, VisualEvidenceError> {
        self.state
            .lock()
            .map_err(|_| VisualEvidenceError::LockPoisoned)
    }

    fn slot_path(&self, phase: EvidencePhase, index: u8) -> PathBuf {
        let prefix = match phase {
            EvidencePhase::Before => "before",
            EvidencePhase::After => "after",
        };
        self.current_dir.join(format!("{prefix}-{index:02}.jpg"))
    }
}
