use crate::commands::project_store;
use crate::domain::CreatorProject;
use crate::store::StoreError;
use crate::tts_credentials::{minimax_api_key_status, set_minimax_api_key, MiniMaxCredentialStatus};
use crate::tts_job_engine::run_tts_job;
use crate::tts_job_registry::{TtsJobRegistry, TtsJobStatus};
use crate::tts_job_types::TtsJobEvent;
use crate::tts_minimax_client::MiniMaxClient;
use crate::tts_project::{
    commit_tts_result, current_artifact_paths, prepare_tts_project, TtsProjectPreparation,
};
use std::path::PathBuf;
use std::sync::OnceLock;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_fs::FsExt;
use uuid::Uuid;

struct TtsClients {
    client: MiniMaxClient,
}

pub struct TtsRuntime {
    registry: TtsJobRegistry,
    clients: OnceLock<Result<TtsClients, String>>,
}

impl TtsRuntime {
    pub fn new() -> Self {
        Self {
            registry: TtsJobRegistry::new(),
            clients: OnceLock::new(),
        }
    }

    fn clients(&self) -> Result<&TtsClients, String> {
        match self.clients.get_or_init(|| {
            Ok(TtsClients {
                client: MiniMaxClient::new().map_err(|error| error.to_string())?,
            })
        }) {
            Ok(clients) => Ok(clients),
            Err(error) => Err(error.clone()),
        }
    }
}

#[tauri::command]
pub async fn tts_minimax_credential_status() -> MiniMaxCredentialStatus {
    tauri::async_runtime::spawn_blocking(minimax_api_key_status)
        .await
        .unwrap_or(MiniMaxCredentialStatus::Unavailable)
}

#[tauri::command]
pub async fn tts_minimax_set_api_key(api_key: String) -> Result<MiniMaxCredentialStatus, String> {
    tauri::async_runtime::spawn_blocking(move || set_minimax_api_key(&api_key))
        .await
        .map_err(|_| "Không lưu được MiniMax API key".to_owned())?
        .map_err(|error| error.to_string())?;
    Ok(MiniMaxCredentialStatus::Configured)
}

#[tauri::command]
pub async fn tts_generate_project(
    app: AppHandle,
    runtime: State<'_, TtsRuntime>,
    project_id: String,
    expected_updated_at_ms: u64,
    request_id: String,
    on_progress: Channel<TtsJobEvent>,
) -> Result<CreatorProject, String> {
    validate_uuid("projectId", &project_id)?;
    validate_uuid("requestId", &request_id)?;
    let clients = runtime.clients()?;
    let store = project_store(&app)?;
    let project_dir = store
        .project_dir(&project_id)
        .map_err(|error| error.to_string())?;
    if !project_dir.is_dir() {
        return Err("Project phải được lưu trước khi tạo giọng".to_owned());
    }
    let project = store.load(&project_id).map_err(|error| error.to_string())?;
    ensure_revision(&project, expected_updated_at_ms)?;
    match prepare_tts_project(&project, &project_dir)? {
        TtsProjectPreparation::Complete { artifact_paths } => {
            allow_artifact_paths(&app, &artifact_paths)?;
            Ok(project)
        }
        TtsProjectPreparation::Generate(input) => {
            let lease = runtime
                .registry
                .begin(&project_id, &request_id)
                .map_err(|error| error.to_string())?;
            let cancel_on_channel_error = lease.token().clone();
            let result = run_tts_job(&input, &clients.client, lease.token(), move |event| {
                if on_progress.send(event).is_err() {
                    cancel_on_channel_error.cancel();
                }
            })
            .await
            .map_err(|error| error.to_string())?;
            let saved = commit_tts_result(&store, &project_id, expected_updated_at_ms, &result)?;
            let artifact_paths = current_artifact_paths(&saved, &project_dir)?;
            allow_artifact_paths(&app, &artifact_paths)?;
            drop(lease);
            Ok(saved)
        }
    }
}

#[tauri::command]
pub fn tts_cancel(
    runtime: State<'_, TtsRuntime>,
    project_id: String,
    request_id: String,
) -> Result<bool, String> {
    validate_uuid("projectId", &project_id)?;
    validate_uuid("requestId", &request_id)?;
    Ok(runtime.registry.cancel(&project_id, &request_id))
}

#[tauri::command]
pub fn tts_job_status(
    runtime: State<'_, TtsRuntime>,
    project_id: String,
) -> Result<TtsJobStatus, String> {
    validate_uuid("projectId", &project_id)?;
    Ok(runtime.registry.status(&project_id))
}

fn validate_uuid(label: &str, value: &str) -> Result<(), String> {
    Uuid::parse_str(value)
        .map(|_| ())
        .map_err(|_| format!("{label} không hợp lệ"))
}

fn ensure_revision(project: &CreatorProject, expected: u64) -> Result<(), String> {
    if project.updated_at_ms == expected {
        return Ok(());
    }
    Err(StoreError::Conflict {
        project_id: project.id.clone(),
        expected,
        actual: project.updated_at_ms,
    }
    .to_string())
}

fn allow_artifact_paths(app: &AppHandle, paths: &[PathBuf]) -> Result<(), String> {
    for path in paths {
        app.fs_scope()
            .allow_file(path)
            .map_err(|_| "Không cấp được quyền đọc TTS artifact cho Studio".to_owned())?;
        app.asset_protocol_scope()
            .allow_file(path)
            .map_err(|_| "Không cấp được quyền asset protocol cho TTS artifact".to_owned())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{validate_uuid, TtsRuntime};

    #[test]
    fn runtime_constructor_defers_http_clients() {
        let runtime = TtsRuntime::new();

        assert!(runtime.clients.get().is_none());
    }

    #[test]
    fn command_ids_must_be_uuids() {
        assert!(validate_uuid("projectId", &uuid::Uuid::new_v4().to_string()).is_ok());
        assert!(validate_uuid("projectId", "../project").is_err());
        assert!(validate_uuid("requestId", "request-1").is_err());
    }
}
