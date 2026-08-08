use crate::codex_cli::CodexUsage;
use crate::creator_ai_types::{
    CodexUsageRun, CreatorAiState, CreatorAiStoreError, CreatorCorrection, CreatorLearning,
    CreatorLearningKind, CreatorProjectKnowledgeBinding, CreatorUsageFlow, CreatorUsageFlowStatus,
    CreatorKnowledgeRevision, CreatorVoiceSample,
};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

const MAX_KNOWLEDGE_CHARS: usize = 200_000;
const MAX_KNOWLEDGE_REVISIONS: usize = 100;
const MAX_SAMPLE_CHARS: usize = 120_000;
const MAX_CORRECTION_NOTE_CHARS: usize = 20_000;
const MAX_VOICE_SAMPLES: usize = 20;
pub(crate) const MAX_CORRECTIONS: usize = 50;
pub(crate) const MAX_LEARNINGS: usize = 500;
static STORE_MUTEX: Mutex<()> = Mutex::new(());

pub struct CreatorAiStore {
    root: PathBuf,
}

impl CreatorAiStore {
    pub fn new(app_root: PathBuf) -> Self {
        Self {
            root: app_root.join("ai"),
        }
    }

    pub fn load(&self) -> Result<CreatorAiState, CreatorAiStoreError> {
        let _guard = STORE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.load_unlocked()
    }

    pub fn put_knowledge(
        &self,
        project_id: &str,
        label: &str,
        text: &str,
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        validate_text("Project id", project_id, 100)?;
        validate_text("Tên phiên bản", label, 80)?;
        validate_text("Nội dung version pack", text, MAX_KNOWLEDGE_CHARS)?;
        self.change(|state| {
            let content_sha256 = sha256(text);
            let revision_id = if let Some(existing) =
                state.knowledge_revisions.iter().find(|item| {
                    item.version_label == label.trim() && item.content_sha256 == content_sha256
                }) {
                existing.id.clone()
            } else {
                if state.knowledge_revisions.len() >= MAX_KNOWLEDGE_REVISIONS {
                    return Err(CreatorAiStoreError::Invalid(format!(
                        "Kho version pack đã đạt giới hạn {MAX_KNOWLEDGE_REVISIONS}"
                    )));
                }
                let id = Uuid::new_v4().to_string();
                state.knowledge_revisions.push(CreatorKnowledgeRevision {
                    id: id.clone(),
                    version_label: label.trim().to_owned(),
                    source_text: text.trim().to_owned(),
                    content_sha256,
                    created_at_ms: now_ms(),
                });
                id
            };
            state.active_knowledge_id = Some(revision_id.clone());
            if let Some(binding) = state
                .project_knowledge_bindings
                .iter_mut()
                .find(|binding| binding.project_id == project_id)
            {
                binding.knowledge_revision_id = revision_id;
                binding.updated_at_ms = now_ms();
            } else {
                state
                    .project_knowledge_bindings
                    .push(CreatorProjectKnowledgeBinding {
                        project_id: project_id.to_owned(),
                        knowledge_revision_id: revision_id,
                        last_director_knowledge_revision_id: None,
                        updated_at_ms: now_ms(),
                    });
            }
            Ok(())
        })
    }

    pub fn add_voice_sample(
        &self,
        project_id: &str,
        text: &str,
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        validate_text("Project id", project_id, 100)?;
        validate_text("Mẫu kịch bản", text, MAX_SAMPLE_CHARS)?;
        self.change(|state| {
            let content_sha256 = sha256(text);
            if state
                .voice_samples
                .iter()
                .any(|item| item.content_sha256 == content_sha256)
            {
                return Ok(());
            }
            if state.voice_samples.len() >= MAX_VOICE_SAMPLES {
                return Err(CreatorAiStoreError::Invalid(
                    "Tối đa 20 mẫu giọng; hãy dùng lại mẫu đã có".to_owned(),
                ));
            }
            state.voice_samples.push(CreatorVoiceSample {
                id: Uuid::new_v4().to_string(),
                project_id: project_id.to_owned(),
                text: text.trim().to_owned(),
                content_sha256,
                created_at_ms: now_ms(),
            });
            Ok(())
        })
    }

    pub fn record_correction(
        &self,
        project_id: &str,
        knowledge_revision_id: &str,
        ai_draft: &str,
        final_script: &str,
        user_note: &str,
        lessons: &[(String, String, String, CreatorLearningKind)],
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        validate_text("Project id", project_id, 100)?;
        validate_text("Knowledge revision id", knowledge_revision_id, 100)?;
        validate_text("Bản AI", ai_draft, MAX_SAMPLE_CHARS)?;
        validate_text("Bản sửa cuối", final_script, MAX_SAMPLE_CHARS)?;
        if user_note.chars().count() > MAX_CORRECTION_NOTE_CHARS {
            return Err(CreatorAiStoreError::Invalid(
                "Ghi chú correction vượt 20000 ký tự".to_owned(),
            ));
        }
        if lessons.is_empty() || lessons.len() > 5 {
            return Err(CreatorAiStoreError::Invalid(
                "Mỗi lượt phải có 1..5 bài học".to_owned(),
            ));
        }
        for (rule, reason, scope, _) in lessons {
            validate_text("Bài học", rule, 2_000)?;
            validate_text("Lý do bài học", reason, 2_000)?;
            validate_text("Phạm vi bài học", scope, 80)?;
        }
        self.change(|state| {
            if state
                .bound_knowledge(project_id)
                .map(|item| item.id.as_str())
                != Some(knowledge_revision_id)
            {
                return Err(CreatorAiStoreError::Invalid(
                    "Version pack đã đổi trong lúc AI học".to_owned(),
                ));
            }
            let ai_draft_sha256 = sha256(ai_draft);
            let final_script_sha256 = sha256(final_script);
            if state.corrections.iter().any(|item| {
                item.project_id == project_id
                    && item.knowledge_revision_id == knowledge_revision_id
                    && item.ai_draft_sha256 == ai_draft_sha256
                    && item.final_script_sha256 == final_script_sha256
            }) {
                return Ok(());
            }
            if state.corrections.len() >= MAX_CORRECTIONS {
                return Err(CreatorAiStoreError::Invalid(
                    "Kho correction đã đạt giới hạn 50".to_owned(),
                ));
            }
            if state.learnings.len() + lessons.len() > MAX_LEARNINGS {
                return Err(CreatorAiStoreError::Invalid(
                    "Kho bài học đã đạt giới hạn 500".to_owned(),
                ));
            }
            let correction_id = Uuid::new_v4().to_string();
            state.corrections.push(CreatorCorrection {
                id: correction_id.clone(),
                project_id: project_id.to_owned(),
                knowledge_revision_id: knowledge_revision_id.to_owned(),
                ai_draft: ai_draft.trim().to_owned(),
                final_script: final_script.trim().to_owned(),
                user_note: user_note.trim().to_owned(),
                ai_draft_sha256,
                final_script_sha256: final_script_sha256.clone(),
                created_at_ms: now_ms(),
            });
            if state.voice_samples.len() < MAX_VOICE_SAMPLES
                && !state
                    .voice_samples
                    .iter()
                    .any(|item| item.content_sha256 == final_script_sha256)
            {
                state.voice_samples.push(CreatorVoiceSample {
                    id: Uuid::new_v4().to_string(),
                    project_id: project_id.to_owned(),
                    text: final_script.trim().to_owned(),
                    content_sha256: final_script_sha256,
                    created_at_ms: now_ms(),
                });
            }
            for (rule, reason, scope, kind) in lessons {
                state.learnings.push(CreatorLearning {
                    id: Uuid::new_v4().to_string(),
                    project_id: project_id.to_owned(),
                    source_correction_id: Some(correction_id.clone()),
                    knowledge_revision_id: Some(knowledge_revision_id.to_owned()),
                    rule: rule.trim().to_owned(),
                    reason: reason.trim().to_owned(),
                    scope: scope.trim().to_owned(),
                    kind: *kind,
                    enabled: true,
                    created_at_ms: now_ms(),
                });
            }
            Ok(())
        })
    }

    pub fn set_learning_enabled(
        &self,
        id: &str,
        enabled: bool,
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        self.change(|state| {
            let item = state
                .learnings
                .iter_mut()
                .find(|item| item.id == id)
                .ok_or_else(|| CreatorAiStoreError::Invalid("Không tìm thấy bài học".to_owned()))?;
            item.enabled = enabled;
            Ok(())
        })
    }

    pub fn record_usage(
        &self,
        operation: &str,
        project_id: Option<&str>,
        usage: CodexUsage,
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        validate_text("Loại tác vụ", operation, 80)?;
        self.change(|state| {
            let recorded_at_ms = now_ms();
            state.usage.run_count = state.usage.run_count.saturating_add(1);
            state.usage.input_tokens = state.usage.input_tokens.saturating_add(usage.input_tokens);
            state.usage.cached_input_tokens = state
                .usage
                .cached_input_tokens
                .saturating_add(usage.cached_input_tokens);
            state.usage.output_tokens = state
                .usage
                .output_tokens
                .saturating_add(usage.output_tokens);
            state.usage.reasoning_output_tokens = state
                .usage
                .reasoning_output_tokens
                .saturating_add(usage.reasoning_output_tokens);
            state.usage.total_tokens = state
                .usage
                .total_tokens
                .saturating_add(usage.total_tokens());
            state.usage.last_run = Some(CodexUsageRun {
                operation: operation.to_owned(),
                project_id: project_id.map(str::to_owned),
                usage,
                recorded_at_ms,
            });
            if matches!(operation, "director" | "temporal-refine") {
                if let Some(project_id) = project_id {
                    if let Some(flow) = state
                        .last_usage_flow
                        .as_mut()
                        .filter(|flow| flow.project_id == project_id && flow.kind == "auto-cut")
                    {
                        flow.run_count = flow.run_count.saturating_add(1);
                        add_usage(&mut flow.usage, usage);
                        flow.updated_at_ms = recorded_at_ms;
                        flow.status = CreatorUsageFlowStatus::HasUsage;
                    }
                }
            }
            Ok(())
        })
    }

    pub fn begin_auto_cut(&self, project_id: &str) -> Result<CreatorAiState, CreatorAiStoreError> {
        validate_text("Project id", project_id, 100)?;
        self.change(|state| {
            let started_at_ms = now_ms();
            state.last_usage_flow = Some(CreatorUsageFlow {
                id: Uuid::new_v4().to_string(),
                project_id: project_id.to_owned(),
                kind: "auto-cut".to_owned(),
                status: CreatorUsageFlowStatus::Running,
                run_count: 0,
                usage: CodexUsage::default(),
                started_at_ms,
                updated_at_ms: started_at_ms,
            });
            Ok(())
        })
    }

    pub fn mark_director_context_used(
        &self,
        project_id: &str,
        knowledge_revision_id: &str,
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        self.change(|state| {
            let binding = state
                .project_knowledge_bindings
                .iter_mut()
                .find(|binding| binding.project_id == project_id)
                .ok_or_else(|| {
                    CreatorAiStoreError::Invalid("Project chưa gắn version pack".to_owned())
                })?;
            if binding.knowledge_revision_id != knowledge_revision_id {
                return Err(CreatorAiStoreError::Invalid(
                    "Version pack đã đổi trong lúc Tự dựng".to_owned(),
                ));
            }
            binding.last_director_knowledge_revision_id = Some(knowledge_revision_id.to_owned());
            binding.updated_at_ms = now_ms();
            Ok(())
        })
    }

    pub fn find_correction(
        &self,
        project_id: &str,
        knowledge_revision_id: &str,
        ai_draft: &str,
        final_script: &str,
    ) -> Result<Option<(CreatorAiState, Vec<CreatorLearning>)>, CreatorAiStoreError> {
        let state = self.load()?;
        let ai_draft_sha256 = sha256(ai_draft);
        let final_script_sha256 = sha256(final_script);
        let Some(correction) = state.corrections.iter().find(|item| {
            item.project_id == project_id
                && item.knowledge_revision_id == knowledge_revision_id
                && item.ai_draft_sha256 == ai_draft_sha256
                && item.final_script_sha256 == final_script_sha256
        }) else {
            return Ok(None);
        };
        let lessons = state
            .learnings
            .iter()
            .filter(|item| item.source_correction_id.as_deref() == Some(correction.id.as_str()))
            .cloned()
            .collect();
        Ok(Some((state, lessons)))
    }

    fn change(
        &self,
        update: impl FnOnce(&mut CreatorAiState) -> Result<(), CreatorAiStoreError>,
    ) -> Result<CreatorAiState, CreatorAiStoreError> {
        let _guard = STORE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let mut state = self.load_unlocked()?;
        update(&mut state)?;
        state.store_revision = state.store_revision.saturating_add(1);
        self.save_unlocked(&state)?;
        Ok(state)
    }

    fn load_unlocked(&self) -> Result<CreatorAiState, CreatorAiStoreError> {
        let paths = [
            self.root.join("creator-ai.v1.json"),
            self.root.join("creator-ai.next.json"),
        ];
        let mut found = false;
        let mut first_error = None;
        let mut valid_states = Vec::new();
        for path in paths {
            if !path.exists() {
                continue;
            }
            found = true;
            let candidate = fs::read(&path)
                .map_err(|source| CreatorAiStoreError::Io {
                    path: path.clone(),
                    source,
                })
                .and_then(|bytes| {
                    serde_json::from_slice::<CreatorAiState>(&bytes)
                        .map_err(CreatorAiStoreError::Json)
                })
                .and_then(|state| {
                    (state.schema_version == crate::creator_ai_types::CREATOR_AI_SCHEMA_VERSION)
                        .then_some(state)
                        .ok_or_else(|| {
                            CreatorAiStoreError::Invalid(
                                "Schema version không được hỗ trợ".to_owned(),
                            )
                        })
                });
            match candidate {
                Ok(state) => valid_states.push(state),
                Err(error) if first_error.is_none() => first_error = Some(error),
                Err(_) => {}
            }
        }
        if let Some(state) = valid_states
            .into_iter()
            .max_by_key(|state| state.store_revision)
        {
            return Ok(state);
        }
        if !found {
            return Ok(CreatorAiState::default());
        }
        Err(first_error.unwrap_or_else(|| {
            CreatorAiStoreError::Invalid("Không có bản sidecar hợp lệ".to_owned())
        }))
    }

    fn save_unlocked(&self, state: &CreatorAiState) -> Result<(), CreatorAiStoreError> {
        fs::create_dir_all(&self.root).map_err(|source| CreatorAiStoreError::Io {
            path: self.root.clone(),
            source,
        })?;
        let path = self.root.join("creator-ai.v1.json");
        let next = self.root.join("creator-ai.next.json");
        let bytes = serde_json::to_vec_pretty(state).map_err(CreatorAiStoreError::Json)?;
        write_synced(&next, &bytes)?;
        fs::copy(&next, &path).map_err(|source| CreatorAiStoreError::Io { path, source })?;
        Ok(())
    }
}

fn add_usage(total: &mut CodexUsage, usage: CodexUsage) {
    total.input_tokens = total.input_tokens.saturating_add(usage.input_tokens);
    total.cached_input_tokens = total
        .cached_input_tokens
        .saturating_add(usage.cached_input_tokens);
    total.output_tokens = total.output_tokens.saturating_add(usage.output_tokens);
    total.reasoning_output_tokens = total
        .reasoning_output_tokens
        .saturating_add(usage.reasoning_output_tokens);
}

fn write_synced(path: &Path, bytes: &[u8]) -> Result<(), CreatorAiStoreError> {
    let mut file = fs::File::create(path).map_err(|source| CreatorAiStoreError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    file.write_all(bytes)
        .map_err(|source| CreatorAiStoreError::Io {
            path: path.to_path_buf(),
            source,
        })?;
    file.sync_all().map_err(|source| CreatorAiStoreError::Io {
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
