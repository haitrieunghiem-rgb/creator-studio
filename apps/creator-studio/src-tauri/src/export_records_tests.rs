use super::*;
#[path = "test_support.rs"]
mod test_support;
use crate::domain::{
    CreateProjectInput, DirectorPlan, DirectorPlanStatus, DirectorScene, StudioWorkflowDefinition,
    StudioWorkflowOutput, StudioWorkflowRunArtifact, StudioWorkflowRunStatus,
    StudioWorkflowSelection, StudioWorkflowStep,
};
use serde_json::json;
use std::fs;
use test_support::TestDir;
use uuid::Uuid;

fn export_file(root: &TestDir) -> PathBuf {
    let path = root.join("workflow.webm");
    fs::write(&path, [0x1a, 0x45, 0xdf, 0xa3]).expect("webm header");
    path
}

fn project() -> CreatorProject {
    CreatorProject::new(CreateProjectInput {
        name: "Export record".to_owned(),
        brief: "Ghi provenance của bản dựng hiện hành".to_owned(),
    })
    .expect("project")
}

fn workflow_selection() -> StudioWorkflowSelection {
    StudioWorkflowSelection {
        definition: StudioWorkflowDefinition {
            id: "editorial-v1".to_owned(),
            version: 1,
            name: "Editorial v1".to_owned(),
            steps: vec![StudioWorkflowStep {
                id: "compose".to_owned(),
                capability: "timeline.precut.compose".to_owned(),
                config: json!({}),
            }],
        },
        inputs: json!({}),
    }
}

fn current_workflow_project() -> CreatorProject {
    let mut project = project();
    let workflow = workflow_selection();
    project.workflow = Some(workflow.clone());
    project.stamp_current_input_hash().expect("workflow hash");
    project.workflow_runs.push(StudioWorkflowRunArtifact {
        id: Uuid::new_v4().to_string(),
        workflow,
        input_hash: project.current_input_hash.clone(),
        status: StudioWorkflowRunStatus::Ready,
        source_bindings: Vec::new(),
        output: StudioWorkflowOutput {
            kind: "timeline-plan".to_owned(),
            payload: json!({}),
        },
        diagnostics: Vec::new(),
        created_at_ms: 2,
    });
    project.validate().expect("valid workflow project");
    project
}

fn current_director_project() -> CreatorProject {
    let mut project = project();
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Director current".to_owned(),
        strategy: "Giữ regression cũ".to_owned(),
        production_recipe: Default::default(),
        script_draft: String::new(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Cảnh".to_owned(),
            purpose: "Export".to_owned(),
            narration: String::new(),
            visual_intent: "Nền".to_owned(),
            asset_uses: Vec::new(),
            duration_sec: 3.0,
            edit_notes: String::new(),
        }],
        confidence: 1.0,
        clarification: String::new(),
        generation_input_hash: project.current_input_hash.clone(),
        source_bindings: Vec::new(),
    });
    project.validate().expect("valid Director project");
    project
}

#[test]
fn records_export_for_current_workflow_without_current_director() {
    let project = current_workflow_project();
    let root = TestDir::new("creator-export-record");
    let updated = append_verified_export(project, &export_file(&root), 3).expect("workflow export");

    assert_eq!(updated.export_records.len(), 1);
    assert_eq!(updated.export_records[0].format, ExportFormat::Webm);
    assert_eq!(
        updated.export_records[0].generation_input_hash,
        updated.current_input_hash
    );
}

#[test]
fn rejects_export_when_selected_workflow_has_no_current_run() {
    let mut project = current_workflow_project();
    project.brief.push_str(" đã đổi");
    project.stamp_current_input_hash().expect("stale hash");
    project.validate().expect("valid stale project");

    let root = TestDir::new("creator-export-record");
    let error = append_verified_export(project, &export_file(&root), 3).unwrap_err();
    assert!(error.contains("chưa ready") || error.contains("stale"));
}

#[test]
fn keeps_recording_current_director_export() {
    let root = TestDir::new("creator-export-record");
    let updated = append_verified_export(current_director_project(), &export_file(&root), 3)
        .expect("Director export");

    assert_eq!(updated.export_records.len(), 1);
}
