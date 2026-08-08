use crate::commands::project_store;
use crate::source_binding::{
    verify_project_asset_source_bindings, verify_ready_plan_source_bindings,
};
use crate::store::{ProjectStore, StoreError};
use tauri::AppHandle;
use uuid::Uuid;

pub(crate) fn verify_authoritative_sources(
    store: &ProjectStore,
    project_id: &str,
    expected_updated_at_ms: u64,
) -> Result<(), String> {
    Uuid::parse_str(project_id).map_err(|_| "projectId kiểm tra nguồn không hợp lệ".to_owned())?;
    let project = store.load(project_id).map_err(|error| error.to_string())?;
    if project.id != project_id {
        return Err("Project authoritative không khớp projectId kiểm tra nguồn".to_owned());
    }
    if project.updated_at_ms != expected_updated_at_ms {
        return Err(StoreError::Conflict {
            project_id: project.id,
            expected: expected_updated_at_ms,
            actual: project.updated_at_ms,
        }
        .to_string());
    }
    project.validate()?;
    if let Some(run) = project
        .workflow_runs
        .iter()
        .rev()
        .find(|run| run.input_hash == project.current_input_hash)
    {
        return verify_project_asset_source_bindings(&project, &run.source_bindings);
    }
    verify_ready_plan_source_bindings(&project)
}

#[tauri::command]
pub async fn source_binding_verify(
    app: AppHandle,
    project_id: String,
    expected_updated_at_ms: u64,
) -> Result<(), String> {
    let store = project_store(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        verify_authoritative_sources(&store, &project_id, expected_updated_at_ms)
    })
    .await
    .map_err(|_| "Luồng kiểm tra source binding bị gián đoạn".to_owned())?
}
