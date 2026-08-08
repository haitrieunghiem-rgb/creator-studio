use crate::asset_provenance;
use crate::commands::project_store;
use crate::domain::{CreatorProject, DirectorPlan, DirectorPlanStatus};
use crate::store::{ProjectStore, StoreError};
use crate::temporal_refinement;
use tauri::AppHandle;
use uuid::Uuid;

#[tauri::command]
pub async fn temporal_refine_project(
    app: AppHandle,
    project_id: String,
    expected_updated_at_ms: u64,
) -> Result<CreatorProject, String> {
    validate_uuid(&project_id)?;
    let store = project_store(&app)?;
    let project_dir = store
        .project_dir(&project_id)
        .map_err(|error| error.to_string())?;
    if !project_dir.is_dir() {
        return Err("Project phải được lưu trước khi temporal refinement".to_owned());
    }
    let project = store.load(&project_id).map_err(|error| error.to_string())?;
    ensure_revision(&project, expected_updated_at_ms)?;
    ensure_current_ready_plan(&project)?;
    asset_provenance::verify_project_catalog(&app, &project).map_err(|error| error.to_string())?;

    let refined_plan = temporal_refinement::refine_temporal(&project_dir, &project)
        .await
        .map_err(|error| error.to_string())?;
    commit_temporal_plan(&store, &project_id, expected_updated_at_ms, refined_plan)
}

pub(crate) fn commit_temporal_plan(
    store: &ProjectStore,
    project_id: &str,
    expected_updated_at_ms: u64,
    plan: DirectorPlan,
) -> Result<CreatorProject, String> {
    let mut current = store.load(project_id).map_err(|error| error.to_string())?;
    ensure_revision(&current, expected_updated_at_ms)?;
    ensure_current_ready_plan(&current)?;
    if plan.status != DirectorPlanStatus::Ready
        || plan.generation_input_hash != current.current_input_hash
    {
        return Err("Temporal DirectorPlan không khớp generation hiện tại".to_owned());
    }
    current.director_plan = Some(plan);
    current.validate()?;
    store
        .save_if_revision(current, expected_updated_at_ms)
        .map_err(|error| error.to_string())
}

fn ensure_current_ready_plan(project: &CreatorProject) -> Result<(), String> {
    project.validate()?;
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| "Project chưa có DirectorPlan".to_owned())?;
    if plan.status != DirectorPlanStatus::Ready
        || plan.generation_input_hash != project.current_input_hash
    {
        return Err("DirectorPlan chưa ready hoặc đã stale".to_owned());
    }
    Ok(())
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

pub(crate) fn validate_uuid(value: &str) -> Result<(), String> {
    Uuid::parse_str(value)
        .map(|_| ())
        .map_err(|_| "projectId temporal không hợp lệ".to_owned())
}

#[cfg(test)]
#[path = "temporal_commands_tests.rs"]
mod tests;
