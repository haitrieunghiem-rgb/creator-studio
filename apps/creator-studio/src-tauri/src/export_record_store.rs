use crate::domain::CreatorProject;
use crate::export_records::append_verified_export;
use crate::source_binding_commands::verify_authoritative_sources;
use crate::store::{ProjectStore, StoreError};
use std::path::Path;
use uuid::Uuid;

pub fn record_verified_export(
    store: &ProjectStore,
    project_id: &str,
    expected_updated_at_ms: u64,
    requested_path: &Path,
    exported_at_ms: u64,
) -> Result<CreatorProject, String> {
    validate_project_id(project_id)?;
    let current = store.load(project_id).map_err(|error| error.to_string())?;
    if current.id != project_id {
        return Err("Project đã lưu không khớp project đã yêu cầu".to_owned());
    }
    ensure_revision(&current, expected_updated_at_ms)?;
    verify_authoritative_sources(store, project_id, expected_updated_at_ms)?;
    let updated = append_verified_export(current, requested_path, exported_at_ms)?;
    store
        .save_if_revision(updated, expected_updated_at_ms)
        .map_err(|error| error.to_string())
}

fn validate_project_id(project_id: &str) -> Result<(), String> {
    Uuid::parse_str(project_id)
        .map(|_| ())
        .map_err(|_| "projectId export không hợp lệ".to_owned())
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
