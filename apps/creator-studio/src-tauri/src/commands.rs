use crate::creator_ai_store::CreatorAiStore;
use crate::director;
use crate::domain::{
    CreateProjectInput, CreatorProject, DirectorPlan, DirectorPlanStatus, ScanLibraryInput,
    ScriptDocument,
};
use crate::library;
use crate::store::{ProjectStore, StoreError};
use crate::studio_agent::{self, StudioAgentInput, StudioAgentTurn};
#[cfg(feature = "wdio")]
use std::path::Component;
use std::path::PathBuf;
use tauri::AppHandle;
use tauri::Manager;

fn creator_root(data_dir: PathBuf) -> PathBuf {
    data_dir.join("creator-studio")
}

#[cfg(feature = "wdio")]
pub(crate) fn app_root(_app: &AppHandle) -> Result<PathBuf, String> {
    isolated_app_root(
        std::env::var_os("CREATOR_E2E_ROOT"),
        std::env::var_os("CREATOR_E2E_APPDATA"),
    )
}

#[cfg(feature = "wdio")]
fn normalize_e2e_path(name: &str, value: Option<std::ffi::OsString>) -> Result<PathBuf, String> {
    let path = value
        .map(PathBuf::from)
        .ok_or_else(|| format!("Binary E2E cần {name}"))?;
    if !path.is_absolute() {
        return Err(format!("{name} phải là đường dẫn tuyệt đối"));
    }

    let mut normalized = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => return Err(format!("{name} không được chứa `..`")),
            _ => normalized.push(component.as_os_str()),
        }
    }
    Ok(normalized)
}

#[cfg(feature = "wdio")]
fn isolated_app_root(
    root_value: Option<std::ffi::OsString>,
    app_data_value: Option<std::ffi::OsString>,
) -> Result<PathBuf, String> {
    let root = normalize_e2e_path("CREATOR_E2E_ROOT", root_value)?;
    let app_data = normalize_e2e_path("CREATOR_E2E_APPDATA", app_data_value)?;
    let (checked_root, checked_app_data) = if root.exists() && app_data.exists() {
        (
            root.canonicalize()
                .map_err(|error| format!("Không canonicalize được CREATOR_E2E_ROOT: {error}"))?,
            app_data
                .canonicalize()
                .map_err(|error| format!("Không canonicalize được CREATOR_E2E_APPDATA: {error}"))?,
        )
    } else {
        (root, app_data)
    };
    if checked_app_data == checked_root || !checked_app_data.starts_with(&checked_root) {
        return Err(
            "CREATOR_E2E_APPDATA phải là thư mục con riêng của CREATOR_E2E_ROOT".to_owned(),
        );
    }
    Ok(creator_root(checked_app_data))
}

#[cfg(not(feature = "wdio"))]
pub(crate) fn app_root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .data_dir()
        .map(creator_root)
        .map_err(|error| format!("Không xác định được app data: {error}"))
}

pub(crate) fn project_store(app: &AppHandle) -> Result<ProjectStore, String> {
    Ok(ProjectStore::new(app_root(app)?.join("projects")))
}

fn merge_user_editable(current: &CreatorProject, incoming: CreatorProject) -> CreatorProject {
    let incoming_script = incoming.script.clone();
    let incoming_document = incoming.script_document.clone();
    let document_changed = incoming_document != current.script_document;
    let mut merged = current.clone();
    merged.name = incoming.name;
    merged.brief = incoming.brief;
    if document_changed && !incoming_document.scenes.is_empty() {
        merged.replace_script_document(incoming_document);
    } else if incoming_script != current.script {
        merged.replace_script_with_plain(&incoming_script);
    }
    merged.output_spec = incoming.output_spec;
    merged.library_folder = incoming.library_folder;
    merged.assets = incoming.assets;
    merged.library = incoming.library;
    merged.voice.settings = incoming.voice.settings;
    merged.workflow = incoming.workflow;
    merged
}

fn apply_director_plan(
    mut project: CreatorProject,
    mut plan: DirectorPlan,
) -> Result<CreatorProject, String> {
    if plan.status == DirectorPlanStatus::Ready && project.script.trim().is_empty() {
        project.replace_script_document(ScriptDocument::from_director_plan(&plan));
    }
    project.stamp_current_input_hash()?;
    plan.generation_input_hash = project.current_input_hash.clone();
    project.director_plan = Some(plan);
    project.validate()?;
    Ok(project)
}

fn conflict(project_id: &str, expected: u64, actual: u64) -> StoreError {
    StoreError::Conflict {
        project_id: project_id.to_owned(),
        expected,
        actual,
    }
}

#[tauri::command]
pub fn project_list(app: AppHandle) -> Result<Vec<CreatorProject>, String> {
    project_store(&app)?
        .list()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn project_create(app: AppHandle, input: CreateProjectInput) -> Result<CreatorProject, String> {
    project_store(&app)?
        .create(input)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn project_save(app: AppHandle, project: CreatorProject) -> Result<CreatorProject, String> {
    let store = project_store(&app)?;
    let expected_updated_at_ms = project.updated_at_ms;
    let current = store.load(&project.id).map_err(|error| error.to_string())?;
    if current.updated_at_ms != expected_updated_at_ms {
        return Err(
            conflict(&project.id, expected_updated_at_ms, current.updated_at_ms).to_string(),
        );
    }
    let merged = merge_user_editable(&current, project);
    let catalog_changed =
        current.library_folder != merged.library_folder || current.assets != merged.assets;
    if catalog_changed {
        asset_provenance::verify_project_catalog(&app, &merged)
            .map_err(|error| error.to_string())?;
    }
    store
        .save_if_revision(merged, expected_updated_at_ms)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn project_delete(app: AppHandle, project_id: String) -> Result<(), String> {
    let store = project_store(&app)?;
    tauri::async_runtime::spawn_blocking(move || store.delete(&project_id))
        .await
        .map_err(|_| "Luồng xoá project bị gián đoạn".to_owned())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn library_scan(
    app: AppHandle,
    input: ScanLibraryInput,
) -> Result<library::LibraryScanResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut input = input;
        let root = asset_provenance::verify_library_folder(&app, &input.folder)
            .map_err(|error| error.to_string())?;
        app.asset_protocol_scope()
            .allow_directory(&root, true)
            .map_err(|_| "Không cấp được quyền preview cho Creator Library".to_owned())?;
        input.folder = root.to_string_lossy().into_owned();
        library::scan_library(input).map_err(|error| error.to_string())
    })
    .await
    .map_err(|_| "Luồng quét Library bị gián đoạn".to_owned())?
}

#[tauri::command]
pub async fn director_run(
    app: AppHandle,
    project_id: String,
    expected_updated_at_ms: u64,
) -> Result<CreatorProject, String> {
    let store = project_store(&app)?;
    let project_dir = store
        .project_dir(&project_id)
        .map_err(|error| error.to_string())?;
    if !project_dir.is_dir() {
        return Err("Project phải được lưu trước khi chạy AI Director".to_owned());
    }
    let saved = store.load(&project_id).map_err(|error| error.to_string())?;
    if saved.updated_at_ms != expected_updated_at_ms {
        return Err(conflict(&project_id, expected_updated_at_ms, saved.updated_at_ms).to_string());
    }
    asset_provenance::verify_project_catalog(&app, &saved).map_err(|error| error.to_string())?;
    let director_run = director::run_director(&project_dir, &saved)
        .await
        .map_err(|error| error.to_string())?;
    let plan = director_run.plan;
    let knowledge_revision_id = director_run.knowledge_revision_id;
    asset_provenance::verify_project_catalog(&app, &saved).map_err(|error| error.to_string())?;
    let (saved, plan) = tauri::async_runtime::spawn_blocking(move || {
        let mut plan = plan;
        if plan.status == DirectorPlanStatus::Ready {
            plan.source_bindings = crate::source_binding::bind_ready_plan_sources(&saved, &plan)?;
        }
        Ok::<_, String>((saved, plan))
    })
    .await
    .map_err(|_| "Luồng khóa source binding bị gián đoạn".to_owned())??;
    let updated = apply_director_plan(saved, plan)?;
    let persisted = store
        .save_if_revision(updated, expected_updated_at_ms)
        .map_err(|error| error.to_string())?;
    if let (Ok(root), Some(revision_id)) = (app_root(&app), knowledge_revision_id) {
        if let Err(error) =
            CreatorAiStore::new(root).mark_director_context_used(&project_id, &revision_id)
        {
            eprintln!("Không ghi được revision context AI Director: {error}");
        }
    }
    Ok(persisted)
}

#[tauri::command]
pub async fn studio_agent_turn(
    app: AppHandle,
    input: StudioAgentInput,
) -> Result<StudioAgentTurn, String> {
    let runtime_dir = app_root(&app)?.join("studio-agent");
    studio_agent::run_studio_agent(&runtime_dir, input)
        .await
        .map_err(|error| error.to_string())
}
use crate::asset_provenance;

#[cfg(test)]
#[path = "commands_tests.rs"]
mod tests;
