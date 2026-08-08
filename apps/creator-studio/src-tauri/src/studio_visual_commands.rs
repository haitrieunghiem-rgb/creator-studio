use crate::commands::project_store;
use crate::store::ProjectStore;
use crate::studio_agent::StudioAgentTurn;
use crate::studio_visual_evidence::{EvidenceBundle, StartedVisualEvidence, VisualEvidenceStore};
use crate::studio_visual_review::run_studio_visual_review;
use serde::Deserialize;
use serde_json::Value;
use std::future::Future;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tauri::ipc::Request;
use tauri::{AppHandle, State};

#[path = "studio_visual_commands_support.rs"]
mod support;
pub(crate) use support::{authoritative_binding, put_raw_frame};
#[cfg(test)]
pub(crate) use support::{canonical_json, snapshot_hash};
use support::{revalidate_binding, validate_review_context, SessionCleanup};

pub const HEADER_EVIDENCE_ID: &str = "x-creator-evidence-id";
pub const HEADER_FRAME_PHASE: &str = "x-creator-frame-phase";
pub const HEADER_FRAME_INDEX: &str = "x-creator-frame-index";
pub const HEADER_TIMESTAMP_MS: &str = "x-creator-timestamp-ms";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioVisualBeginInput {
    pub project_id: String,
    pub expected_revision: u64,
    pub current_input_hash: String,
    pub studio_project_id: String,
    pub studio_scene_id: String,
    pub before_snapshot_hash: String,
    pub after_snapshot_hash: String,
    pub timestamps_ms: Vec<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioVisualConsumeInput {
    pub evidence_id: String,
    pub prompt: String,
    pub context: Value,
}

pub struct StudioVisualRuntime {
    app_root: PathBuf,
    inner: OnceLock<Result<StudioVisualRuntimeInner, String>>,
}

struct StudioVisualRuntimeInner {
    evidence: VisualEvidenceStore,
    review_dir: PathBuf,
}

impl StudioVisualRuntime {
    pub fn new(app_root: impl AsRef<Path>) -> Result<Self, String> {
        Ok(Self {
            app_root: app_root.as_ref().to_path_buf(),
            inner: OnceLock::new(),
        })
    }

    pub fn from_app(app: &AppHandle) -> Result<Self, String> {
        Self::new(crate::commands::app_root(app)?)
    }

    fn runtime(&self) -> Result<&StudioVisualRuntimeInner, String> {
        match self.inner.get_or_init(|| {
            std::fs::create_dir_all(&self.app_root).map_err(|error| error.to_string())?;
            Ok(StudioVisualRuntimeInner {
                evidence: VisualEvidenceStore::new(&self.app_root)
                    .map_err(|error| error.to_string())?,
                review_dir: self.app_root.join("studio-visual-review"),
            })
        }) {
            Ok(runtime) => Ok(runtime),
            Err(error) => Err(error.clone()),
        }
    }

    fn evidence(&self) -> Result<&VisualEvidenceStore, String> {
        Ok(&self.runtime()?.evidence)
    }

    fn review_dir(&self) -> Result<&Path, String> {
        Ok(self.runtime()?.review_dir.as_path())
    }
}

#[cfg(test)]
pub(crate) fn begin_visual_session(
    runtime: &StudioVisualRuntime,
    store: &ProjectStore,
    input: StudioVisualBeginInput,
) -> Result<StartedVisualEvidence, String> {
    runtime
        .evidence()?
        .begin(authoritative_binding(store, input)?)
        .map_err(|error| error.to_string())
}

pub(crate) async fn consume_with_reviewer<F, Fut>(
    runtime: &StudioVisualRuntime,
    store: &ProjectStore,
    input: StudioVisualConsumeInput,
    reviewer: F,
) -> Result<StudioAgentTurn, String>
where
    F: FnOnce(EvidenceBundle, String, Value) -> Fut,
    Fut: Future<Output = Result<StudioAgentTurn, String>>,
{
    let evidence = runtime.evidence()?;
    let binding = evidence
        .active_binding(&input.evidence_id)
        .map_err(|error| error.to_string())?;
    let mut cleanup = SessionCleanup::new(evidence, &input.evidence_id);
    let verification_store = store.clone();
    let verification_binding = binding.clone();
    tauri::async_runtime::spawn_blocking(move || {
        revalidate_binding(&verification_store, &verification_binding)
    })
    .await
    .map_err(|_| "Luồng tái kiểm tra visual binding bị gián đoạn".to_owned())??;
    validate_review_context(&binding, &input.context)?;
    let bundle = evidence
        .consume(&input.evidence_id)
        .map_err(|error| error.to_string())?;
    cleanup.mark_consumed();
    let output = reviewer(bundle, input.prompt, input.context).await?;
    let verification_store = store.clone();
    tauri::async_runtime::spawn_blocking(move || revalidate_binding(&verification_store, &binding))
        .await
        .map_err(|_| "Luồng tái kiểm tra visual binding bị gián đoạn".to_owned())??;
    Ok(output)
}

#[tauri::command]
pub async fn studio_visual_begin(
    app: AppHandle,
    runtime: State<'_, StudioVisualRuntime>,
    input: StudioVisualBeginInput,
) -> Result<StartedVisualEvidence, String> {
    let store = project_store(&app)?;
    let evidence = runtime.evidence()?;
    let binding =
        tauri::async_runtime::spawn_blocking(move || authoritative_binding(&store, input))
            .await
            .map_err(|_| "Luồng kiểm tra nguồn visual bị gián đoạn".to_owned())??;
    evidence.begin(binding).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn studio_visual_put_frame(
    runtime: State<'_, StudioVisualRuntime>,
    request: Request<'_>,
) -> Result<(), String> {
    put_raw_frame(&runtime, request.headers(), request.body())
}

#[tauri::command]
pub async fn studio_visual_consume_review(
    app: AppHandle,
    runtime: State<'_, StudioVisualRuntime>,
    input: StudioVisualConsumeInput,
) -> Result<StudioAgentTurn, String> {
    let store = project_store(&app)?;
    let review_dir = runtime.review_dir()?.to_path_buf();
    consume_with_reviewer(
        &runtime,
        &store,
        input,
        move |bundle, prompt, context| async move {
            run_studio_visual_review(&review_dir, &bundle, prompt, context)
                .await
                .map_err(|error| error.to_string())
        },
    )
    .await
}

#[tauri::command]
pub fn studio_visual_abort(
    runtime: State<'_, StudioVisualRuntime>,
    evidence_id: String,
) -> Result<(), String> {
    runtime
        .evidence()?
        .abort_active(&evidence_id)
        .map_err(|error| error.to_string())
}
