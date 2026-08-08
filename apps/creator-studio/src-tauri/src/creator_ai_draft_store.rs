use crate::creator_ai_types::CreatorAiStoreError;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

const DRAFT_SCHEMA_VERSION: u32 = 1;
const MAX_DRAFTS: usize = 500;
const MAX_SCRIPT_CHARS: usize = 120_000;
static DRAFT_STORE_MUTEX: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreatorAiDraftProvenance {
    pub id: String,
    pub project_id: String,
    pub knowledge_revision_id: String,
    pub source_updated_at_ms: u64,
    pub source_script_sha256: String,
    pub ai_draft: String,
    pub ai_draft_sha256: String,
    pub generated_at_ms: u64,
    pub applied_project_updated_at_ms: Option<u64>,
    pub learned_at_ms: Option<u64>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreatorAiDraftState {
    pub schema_version: u32,
    #[serde(default)]
    pub store_revision: u64,
    pub drafts: Vec<CreatorAiDraftProvenance>,
}

impl Default for CreatorAiDraftState {
    fn default() -> Self {
        Self {
            schema_version: DRAFT_SCHEMA_VERSION,
            store_revision: 0,
            drafts: Vec::new(),
        }
    }
}

impl CreatorAiDraftState {
    pub fn pending_for_project(&self, project_id: &str) -> Option<&CreatorAiDraftProvenance> {
        self.drafts
            .iter()
            .rev()
            .find(|draft| draft.project_id == project_id)
            .filter(|draft| draft.learned_at_ms.is_none())
    }
}

pub struct CreatorAiDraftStore {
    root: PathBuf,
}

impl CreatorAiDraftStore {
    pub fn new(app_root: PathBuf) -> Self {
        Self {
            root: app_root.join("ai"),
        }
    }

    pub fn load(&self) -> Result<CreatorAiDraftState, CreatorAiStoreError> {
        let _guard = DRAFT_STORE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.load_unlocked()
    }

    pub fn ensure_capacity(&self) -> Result<(), CreatorAiStoreError> {
        let state = self.load()?;
        if state.drafts.len() >= MAX_DRAFTS {
            return Err(CreatorAiStoreError::Invalid(format!(
                "Lịch sử bản nháp AI đã đạt giới hạn {MAX_DRAFTS}"
            )));
        }
        Ok(())
    }

    pub fn record_generated(
        &self,
        project_id: &str,
        knowledge_revision_id: &str,
        source_updated_at_ms: u64,
        source_script: &str,
        ai_draft: &str,
    ) -> Result<CreatorAiDraftProvenance, CreatorAiStoreError> {
        validate_text("Project id", project_id, 100)?;
        validate_text("Knowledge revision id", knowledge_revision_id, 100)?;
        validate_text("Bản AI", ai_draft, MAX_SCRIPT_CHARS)?;
        self.change(|state| {
            let source_script_sha256 = sha256(source_script);
            let ai_draft_sha256 = sha256(ai_draft);
            if let Some(existing) = state.drafts.iter().find(|draft| {
                draft.project_id == project_id
                    && draft.knowledge_revision_id == knowledge_revision_id
                    && draft.source_updated_at_ms == source_updated_at_ms
                    && draft.source_script_sha256 == source_script_sha256
                    && draft.ai_draft_sha256 == ai_draft_sha256
            }) {
                return Ok(existing.clone());
            }
            if state.drafts.len() >= MAX_DRAFTS {
                return Err(CreatorAiStoreError::Invalid(format!(
                    "Lịch sử bản nháp AI đã đạt giới hạn {MAX_DRAFTS}"
                )));
            }
            let draft = CreatorAiDraftProvenance {
                id: Uuid::new_v4().to_string(),
                project_id: project_id.to_owned(),
                knowledge_revision_id: knowledge_revision_id.to_owned(),
                source_updated_at_ms,
                source_script_sha256,
                ai_draft: ai_draft.trim().to_owned(),
                ai_draft_sha256,
                generated_at_ms: now_ms(),
                applied_project_updated_at_ms: None,
                learned_at_ms: None,
            };
            state.drafts.push(draft.clone());
            Ok(draft)
        })
    }

    pub fn mark_applied(
        &self,
        draft_id: &str,
        project_id: &str,
        project_updated_at_ms: u64,
    ) -> Result<CreatorAiDraftState, CreatorAiStoreError> {
        self.change(|state| {
            let draft = find_draft_mut(state, draft_id, project_id)?;
            if draft.learned_at_ms.is_some() {
                return Err(CreatorAiStoreError::Invalid(
                    "Bản nháp đã được học, không thể áp dụng lại".to_owned(),
                ));
            }
            draft.applied_project_updated_at_ms = Some(project_updated_at_ms);
            Ok(state.clone())
        })
    }

    pub fn mark_learned(
        &self,
        draft_id: &str,
        project_id: &str,
    ) -> Result<CreatorAiDraftState, CreatorAiStoreError> {
        self.change(|state| {
            let draft = find_draft_mut(state, draft_id, project_id)?;
            if draft.learned_at_ms.is_none() {
                draft.learned_at_ms = Some(now_ms());
            }
            Ok(state.clone())
        })
    }

    pub fn find_matching(
        &self,
        project_id: &str,
        knowledge_revision_id: &str,
        ai_draft: &str,
    ) -> Result<Option<CreatorAiDraftProvenance>, CreatorAiStoreError> {
        let ai_draft_sha256 = sha256(ai_draft);
        Ok(self.load()?.drafts.into_iter().rev().find(|draft| {
            draft.project_id == project_id
                && draft.knowledge_revision_id == knowledge_revision_id
                && draft.ai_draft_sha256 == ai_draft_sha256
        }))
    }

    fn change<T>(
        &self,
        update: impl FnOnce(&mut CreatorAiDraftState) -> Result<T, CreatorAiStoreError>,
    ) -> Result<T, CreatorAiStoreError> {
        let _guard = DRAFT_STORE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let mut state = self.load_unlocked()?;
        let result = update(&mut state)?;
        state.store_revision = state.store_revision.saturating_add(1);
        self.save_unlocked(&state)?;
        Ok(result)
    }

    fn load_unlocked(&self) -> Result<CreatorAiDraftState, CreatorAiStoreError> {
        let paths = [
            self.root.join("creator-ai-drafts.v1.json"),
            self.root.join("creator-ai-drafts.next.json"),
        ];
        let mut found = false;
        let mut first_error = None;
        let mut valid = Vec::new();
        for path in paths {
            if !path.exists() {
                continue;
            }
            found = true;
            let candidate = read_state(&path);
            match candidate {
                Ok(state) => valid.push(state),
                Err(error) if first_error.is_none() => first_error = Some(error),
                Err(_) => {}
            }
        }
        if let Some(state) = valid.into_iter().max_by_key(|state| state.store_revision) {
            return Ok(state);
        }
        if !found {
            return Ok(CreatorAiDraftState::default());
        }
        Err(first_error.unwrap_or_else(|| {
            CreatorAiStoreError::Invalid("Không có bản provenance hợp lệ".to_owned())
        }))
    }

    fn save_unlocked(&self, state: &CreatorAiDraftState) -> Result<(), CreatorAiStoreError> {
        fs::create_dir_all(&self.root).map_err(|source| CreatorAiStoreError::Io {
            path: self.root.clone(),
            source,
        })?;
        let path = self.root.join("creator-ai-drafts.v1.json");
        let next = self.root.join("creator-ai-drafts.next.json");
        let bytes = serde_json::to_vec_pretty(state).map_err(CreatorAiStoreError::Json)?;
        write_synced(&next, &bytes)?;
        fs::copy(&next, &path).map_err(|source| CreatorAiStoreError::Io { path, source })?;
        Ok(())
    }
}

fn find_draft_mut<'a>(
    state: &'a mut CreatorAiDraftState,
    draft_id: &str,
    project_id: &str,
) -> Result<&'a mut CreatorAiDraftProvenance, CreatorAiStoreError> {
    state
        .drafts
        .iter_mut()
        .find(|draft| draft.id == draft_id && draft.project_id == project_id)
        .ok_or_else(|| {
            CreatorAiStoreError::Invalid("Không tìm thấy provenance bản nháp".to_owned())
        })
}

fn read_state(path: &Path) -> Result<CreatorAiDraftState, CreatorAiStoreError> {
    let bytes = fs::read(path).map_err(|source| CreatorAiStoreError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    let state: CreatorAiDraftState =
        serde_json::from_slice(&bytes).map_err(CreatorAiStoreError::Json)?;
    if state.schema_version != DRAFT_SCHEMA_VERSION {
        return Err(CreatorAiStoreError::Invalid(
            "Schema provenance không được hỗ trợ".to_owned(),
        ));
    }
    Ok(state)
}

fn write_synced(path: &Path, bytes: &[u8]) -> Result<(), CreatorAiStoreError> {
    let mut file = fs::File::create(path).map_err(|source| CreatorAiStoreError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|source| CreatorAiStoreError::Io {
            path: path.to_path_buf(),
            source,
        })
}

fn validate_text(label: &str, value: &str, max: usize) -> Result<(), CreatorAiStoreError> {
    let count = value.trim().chars().count();
    (count > 0 && count <= max)
        .then_some(())
        .ok_or_else(|| CreatorAiStoreError::Invalid(format!("{label} phải có 1..{max} ký tự")))
}

fn sha256(value: &str) -> String {
    hex::encode(Sha256::digest(value.trim().as_bytes()))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
