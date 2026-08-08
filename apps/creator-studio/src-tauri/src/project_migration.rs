use crate::domain::{
    CreatorProject, DirectorAssetRole, DirectorAssetUse, DirectorPlan, DirectorPlanStatus,
    DirectorScene, MediaAsset, OutputSpec, ProductionRecipe, ScriptDocument, VoiceState,
    LEGACY_PROJECT_SCHEMA_VERSION, LIBRARY_PROJECT_SCHEMA_VERSION, PREVIOUS_PROJECT_SCHEMA_VERSION,
    PROJECT_SCHEMA_VERSION, WORKFLOW_PROJECT_SCHEMA_VERSION,
};
use serde::Deserialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub(super) enum ProjectDecodeError {
    #[error("Project JSON không hợp lệ: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Schema project {0} chưa được hỗ trợ")]
    Unsupported(u32),
    #[error("Không thể migrate project v1: {0}")]
    InvalidMigration(String),
    #[error("Dữ liệu project v2 không hợp lệ: {0}")]
    InvalidV2(String),
    #[error("Dữ liệu project v3 không hợp lệ: {0}")]
    InvalidV3(String),
    #[error("Dữ liệu project v4 không hợp lệ: {0}")]
    InvalidV4(String),
    #[error("Dữ liệu project v5 không hợp lệ: {0}")]
    InvalidV5(String),
}

pub(super) struct DecodedProject {
    pub project: CreatorProject,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SchemaHeader {
    schema_version: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreatorProjectV1 {
    schema_version: u32,
    id: String,
    name: String,
    brief: String,
    script: String,
    library_folder: Option<String>,
    assets: Vec<MediaAsset>,
    director_plan: Option<DirectorPlanV1>,
    created_at_ms: u64,
    updated_at_ms: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DirectorPlanV1 {
    project_title: String,
    strategy: String,
    script_draft: String,
    scenes: Vec<DirectorSceneV1>,
    confidence: f64,
    clarification: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DirectorSceneV1 {
    id: String,
    title: String,
    purpose: String,
    narration: String,
    visual_intent: String,
    asset_ids: Vec<String>,
    duration_sec: f64,
    edit_notes: String,
}

pub(super) fn project_version(bytes: &[u8]) -> Result<u32, serde_json::Error> {
    serde_json::from_slice::<SchemaHeader>(bytes).map(|header| header.schema_version)
}

pub(super) fn decode_project(bytes: &[u8]) -> Result<DecodedProject, ProjectDecodeError> {
    let version = project_version(bytes)?;
    let project = match version {
        LEGACY_PROJECT_SCHEMA_VERSION => migrate_v1(serde_json::from_slice(bytes)?)?,
        PREVIOUS_PROJECT_SCHEMA_VERSION => migrate_v2(serde_json::from_slice(bytes)?)?,
        WORKFLOW_PROJECT_SCHEMA_VERSION => migrate_v3(serde_json::from_slice(bytes)?)?,
        LIBRARY_PROJECT_SCHEMA_VERSION => migrate_v4(serde_json::from_slice(bytes)?)?,
        PROJECT_SCHEMA_VERSION => decode_v5(serde_json::from_slice(bytes)?)?,
        unsupported => return Err(ProjectDecodeError::Unsupported(unsupported)),
    };
    Ok(DecodedProject { project })
}

fn migrate_v2(value: serde_json::Value) -> Result<CreatorProject, ProjectDecodeError> {
    let has_script_document = value.get("scriptDocument").is_some();
    let mut project: CreatorProject = serde_json::from_value(value)?;
    let old_input_hash = project.current_input_hash.clone();
    let plan_was_current = project.director_plan.as_ref().is_some_and(|plan| {
        (!old_input_hash.is_empty() && plan.generation_input_hash == old_input_hash)
            || (old_input_hash.is_empty() && plan.generation_input_hash.is_empty())
    });
    project.schema_version = PROJECT_SCHEMA_VERSION;
    project.workflow = None;
    project.workflow_runs.clear();
    if !has_script_document {
        let document = legacy_script_document(&project.script, project.director_plan.as_ref());
        project.replace_script_document(document);
    }
    project
        .stamp_current_input_hash()
        .map_err(ProjectDecodeError::InvalidV2)?;
    if plan_was_current {
        if let Some(plan) = project.director_plan.as_mut() {
            plan.generation_input_hash = project.current_input_hash.clone();
        }
    }
    project.validate().map_err(ProjectDecodeError::InvalidV2)?;
    Ok(project)
}

fn migrate_v3(mut project: CreatorProject) -> Result<CreatorProject, ProjectDecodeError> {
    project.schema_version = PROJECT_SCHEMA_VERSION;
    project.validate().map_err(ProjectDecodeError::InvalidV3)?;
    Ok(project)
}

fn migrate_v4(mut project: CreatorProject) -> Result<CreatorProject, ProjectDecodeError> {
    project.schema_version = PROJECT_SCHEMA_VERSION;
    project.validate().map_err(ProjectDecodeError::InvalidV4)?;
    Ok(project)
}

fn decode_v5(project: CreatorProject) -> Result<CreatorProject, ProjectDecodeError> {
    project.validate().map_err(ProjectDecodeError::InvalidV5)?;
    Ok(project)
}

fn migrate_v1(source: CreatorProjectV1) -> Result<CreatorProject, ProjectDecodeError> {
    if source.schema_version != LEGACY_PROJECT_SCHEMA_VERSION {
        return Err(ProjectDecodeError::Unsupported(source.schema_version));
    }
    let assets = source.assets;
    let director_plan = source
        .director_plan
        .map(|plan| migrate_plan(plan, &assets))
        .transpose()?;
    let script_document = legacy_script_document(&source.script, director_plan.as_ref());
    let mut project = CreatorProject {
        schema_version: PROJECT_SCHEMA_VERSION,
        id: source.id,
        name: source.name,
        brief: source.brief,
        script: script_document.to_plain_text(),
        script_document,
        output_spec: OutputSpec::default(),
        library_folder: source.library_folder,
        assets,
        current_input_hash: String::new(),
        director_plan,
        workflow: None,
        workflow_runs: Vec::new(),
        library: Default::default(),
        voice: VoiceState::default(),
        export_records: Vec::new(),
        created_at_ms: source.created_at_ms,
        updated_at_ms: source.updated_at_ms,
    };
    project
        .stamp_current_input_hash()
        .map_err(ProjectDecodeError::InvalidMigration)?;
    let input_hash = project.current_input_hash.clone();
    if let Some(plan) = project.director_plan.as_mut() {
        plan.generation_input_hash = input_hash;
    }
    project
        .validate()
        .map_err(ProjectDecodeError::InvalidMigration)?;
    Ok(project)
}

fn legacy_script_document(script: &str, plan: Option<&DirectorPlan>) -> ScriptDocument {
    if !script.is_empty() {
        return ScriptDocument::from_plain(script);
    }
    match plan {
        Some(plan) if plan.status == DirectorPlanStatus::Ready => {
            ScriptDocument::from_director_plan(plan)
        }
        _ => ScriptDocument::default(),
    }
}

fn migrate_plan(
    source: DirectorPlanV1,
    assets: &[MediaAsset],
) -> Result<DirectorPlan, ProjectDecodeError> {
    let status = if source.clarification.trim().is_empty() {
        DirectorPlanStatus::Ready
    } else {
        DirectorPlanStatus::NeedsClarification
    };
    let scenes = source
        .scenes
        .into_iter()
        .map(|scene| migrate_scene(scene, assets))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(DirectorPlan {
        status,
        project_title: source.project_title,
        strategy: source.strategy,
        production_recipe: ProductionRecipe::default(),
        script_draft: source.script_draft,
        scenes,
        confidence: source.confidence,
        clarification: source.clarification,
        generation_input_hash: String::new(),
        source_bindings: Vec::new(),
    })
}

fn migrate_scene(
    source: DirectorSceneV1,
    assets: &[MediaAsset],
) -> Result<DirectorScene, ProjectDecodeError> {
    let asset_uses = source
        .asset_ids
        .into_iter()
        .map(|asset_id| {
            let asset = assets
                .iter()
                .find(|asset| asset.id == asset_id)
                .ok_or_else(|| {
                    ProjectDecodeError::InvalidMigration(format!(
                        "scene {} tham chiếu asset không tồn tại: {asset_id}",
                        source.id
                    ))
                })?;
            let (role, r#loop) = match asset.kind.as_str() {
                "video" => (DirectorAssetRole::Visual, true),
                "image" => (DirectorAssetRole::Visual, false),
                "audio" => (DirectorAssetRole::Audio, false),
                other => {
                    return Err(ProjectDecodeError::InvalidMigration(format!(
                        "asset {asset_id} có loại không hỗ trợ: {other}"
                    )))
                }
            };
            Ok(DirectorAssetUse {
                asset_id,
                role,
                source_start_sec: 0.0,
                source_end_sec: None,
                gain_db: 0.0,
                r#loop,
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok(DirectorScene {
        id: source.id,
        title: source.title,
        purpose: source.purpose,
        narration: source.narration,
        visual_intent: source.visual_intent,
        asset_uses,
        duration_sec: source.duration_sec,
        edit_notes: source.edit_notes,
    })
}

#[cfg(test)]
#[path = "project_migration_tests.rs"]
mod tests;
