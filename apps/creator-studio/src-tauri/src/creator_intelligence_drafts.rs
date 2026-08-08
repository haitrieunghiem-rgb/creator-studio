use crate::commands;
use crate::creator_ai_draft_store::{CreatorAiDraftProvenance, CreatorAiDraftStore};
use crate::creator_ai_types::CreatorAiState;
use crate::creator_intelligence_types::{CreatorAiStatus, LearningCorrectionInput};
use crate::domain::CreatorProject;
use tauri::AppHandle;

pub(crate) fn ai_draft_store(app: &AppHandle) -> Result<CreatorAiDraftStore, String> {
    Ok(CreatorAiDraftStore::new(commands::app_root(app)?))
}

pub(crate) fn status_for_project(
    app: &AppHandle,
    state: &CreatorAiState,
    project_id: &str,
) -> Result<CreatorAiStatus, String> {
    let drafts = ai_draft_store(app)?
        .load()
        .map_err(|error| error.to_string())?;
    Ok(CreatorAiStatus::for_project(state, project_id).with_drafts(&drafts, project_id))
}

pub(crate) fn correction_draft_id(
    app: &AppHandle,
    input: &LearningCorrectionInput,
) -> Result<Option<String>, String> {
    let store = ai_draft_store(app)?;
    let draft = if let Some(draft_id) = input.draft_id.as_deref() {
        store
            .load()
            .map_err(|error| error.to_string())?
            .drafts
            .into_iter()
            .find(|draft| draft.id == draft_id)
    } else {
        store
            .find_matching(
                &input.project_id,
                &input.knowledge_revision_id,
                &input.ai_draft,
            )
            .map_err(|error| error.to_string())?
    };
    let Some(draft) = draft else {
        if input.draft_id.is_some() {
            return Err("Không tìm thấy provenance bản nháp AI".to_owned());
        }
        return Ok(None);
    };
    if draft.project_id != input.project_id
        || draft.knowledge_revision_id != input.knowledge_revision_id
        || draft.ai_draft.trim() != input.ai_draft.trim()
    {
        return Err("Provenance bản nháp không khớp correction hiện tại".to_owned());
    }
    if input.draft_id.is_some() && draft.applied_project_updated_at_ms.is_none() {
        return Err("Bản nháp AI chưa được Project Kernel xác nhận đã áp dụng".to_owned());
    }
    Ok(Some(draft.id))
}

pub(crate) fn validate_draft_application(
    project: &CreatorProject,
    state: &CreatorAiState,
    draft: &CreatorAiDraftProvenance,
) -> Result<(), String> {
    if draft.project_id != project.id || draft.ai_draft.trim() != project.script.trim() {
        return Err("Project chưa lưu đúng bản nháp AI cần đánh dấu".to_owned());
    }
    if state
        .bound_knowledge(&project.id)
        .map(|knowledge| knowledge.id.as_str())
        != Some(draft.knowledge_revision_id.as_str())
    {
        return Err("Version pack đã đổi kể từ lúc tạo bản nháp AI".to_owned());
    }
    Ok(())
}
