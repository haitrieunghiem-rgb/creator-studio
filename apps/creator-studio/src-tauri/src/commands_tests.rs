use super::*;
use crate::domain::{
    generation_input_hash, CreateProjectInput, DirectorPlanStatus, DirectorScene, ExportFormat,
    ExportRecord, StudioWorkflowDefinition, StudioWorkflowOutput, StudioWorkflowRunArtifact,
    StudioWorkflowRunStatus, StudioWorkflowSelection, StudioWorkflowStep, VoiceArtifact,
};
use serde_json::json;
use std::future::Future;
use uuid::Uuid;

fn project() -> CreatorProject {
    CreatorProject::new(CreateProjectInput {
        name: "Project kernel".to_owned(),
        brief: "Renderer chỉ được sửa field người dùng sở hữu".to_owned(),
    })
    .expect("project")
}

#[test]
fn creator_root_keeps_existing_storage_suffix() {
    assert_eq!(
        creator_root(PathBuf::from("legacy-data")),
        PathBuf::from("legacy-data").join("creator-studio")
    );
}

#[test]
fn library_scan_command_remains_async() {
    fn assert_async_command<F, Fut>(_command: F)
    where
        F: Fn(AppHandle, ScanLibraryInput) -> Fut,
        Fut: Future<Output = Result<library::LibraryScanResult, String>>,
    {
    }

    assert_async_command(library_scan);
}

#[cfg(feature = "wdio")]
#[test]
fn wdio_root_canonicalizes_an_existing_strict_child() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let app_data = root.join("src");
    assert_eq!(
        isolated_app_root(
            Some(root.clone().into_os_string()),
            Some(app_data.clone().into_os_string()),
        )
        .unwrap(),
        app_data
            .canonicalize()
            .unwrap()
            .join("creator-studio")
    );
}

#[cfg(feature = "wdio")]
#[test]
fn wdio_root_is_explicit_absolute_and_fail_closed() {
    let root = std::env::temp_dir().join(format!("creator-wdio-root-{}", Uuid::new_v4()));
    let app_data = root.join("appdata");
    assert_eq!(
        isolated_app_root(
            Some(root.clone().into_os_string()),
            Some(app_data.clone().into_os_string()),
        )
        .unwrap(),
        app_data.join("creator-studio")
    );

    let missing_root =
        isolated_app_root(None, Some(app_data.clone().into_os_string())).unwrap_err();
    assert!(missing_root.contains("CREATOR_E2E_ROOT"));
    let missing_app_data =
        isolated_app_root(Some(root.clone().into_os_string()), None).unwrap_err();
    assert!(missing_app_data.contains("CREATOR_E2E_APPDATA"));

    let relative_root = isolated_app_root(
        Some("relative".into()),
        Some(app_data.clone().into_os_string()),
    )
    .unwrap_err();
    assert!(relative_root.contains("CREATOR_E2E_ROOT"));
    let relative_app_data =
        isolated_app_root(Some(root.clone().into_os_string()), Some("relative".into()))
            .unwrap_err();
    assert!(relative_app_data.contains("CREATOR_E2E_APPDATA"));

    assert!(isolated_app_root(
        Some(root.clone().into_os_string()),
        Some(root.clone().into_os_string()),
    )
    .is_err());
    assert!(isolated_app_root(
        Some(root.clone().into_os_string()),
        Some(root.with_file_name("creator-wdio-sibling").into_os_string()),
    )
    .is_err());

    let traversal = root.join("nested").join("..").join("appdata");
    let traversal_error = isolated_app_root(
        Some(root.into_os_string()),
        Some(traversal.into_os_string()),
    )
    .unwrap_err();
    assert!(traversal_error.contains("CREATOR_E2E_APPDATA"));
}

fn plan(status: DirectorPlanStatus, script_draft: &str) -> DirectorPlan {
    DirectorPlan {
        status,
        project_title: "Bản dựng AI".to_owned(),
        strategy: "Rõ ý".to_owned(),
        production_recipe: Default::default(),
        script_draft: script_draft.to_owned(),
        scenes: if status == DirectorPlanStatus::Ready {
            vec![DirectorScene {
                id: "scene-1".to_owned(),
                title: "Mở đầu".to_owned(),
                purpose: "Hook".to_owned(),
                narration: "Xin chào".to_owned(),
                visual_intent: "Khung hình mở".to_owned(),
                asset_uses: Vec::new(),
                duration_sec: 3.0,
                edit_notes: String::new(),
            }]
        } else {
            Vec::new()
        },
        confidence: 0.8,
        clarification: if status == DirectorPlanStatus::NeedsClarification {
            "Anh muốn video ngang hay dọc?".to_owned()
        } else {
            String::new()
        },
        generation_input_hash: "0".repeat(64),
        source_bindings: Vec::new(),
    }
}

#[test]
fn renderer_merge_preserves_backend_owned_fields() {
    let mut current = project();
    current.director_plan = Some(plan(DirectorPlanStatus::Ready, "Kịch bản AI"));
    current.voice.artifacts = vec![VoiceArtifact {
        scene_id: "scene-1".to_owned(),
        path: "voice.wav".to_owned(),
        duration_sec: 3.0,
        sha256: "1".repeat(64),
        generation_input_hash: "0".repeat(64),
        generated_at_ms: 10,
    }];
    current.export_records = vec![ExportRecord {
        id: Uuid::new_v4().to_string(),
        path: "output.mp4".to_owned(),
        format: ExportFormat::Mp4,
        generation_input_hash: "0".repeat(64),
        exported_at_ms: 11,
    }];
    let mut incoming = current.clone();
    incoming.name = "Tên mới".to_owned();
    incoming.director_plan = None;
    incoming.voice.artifacts.clear();
    incoming.export_records.clear();
    incoming.created_at_ms = 999;
    incoming.current_input_hash = "f".repeat(64);

    let merged = merge_user_editable(&current, incoming);

    assert_eq!(merged.name, "Tên mới");
    assert_eq!(merged.director_plan, current.director_plan);
    assert_eq!(merged.voice.artifacts, current.voice.artifacts);
    assert_eq!(merged.export_records, current.export_records);
    assert_eq!(merged.created_at_ms, current.created_at_ms);
    assert_eq!(merged.current_input_hash, current.current_input_hash);
}

#[test]
fn renderer_merge_accepts_library_favorites_without_touching_artifacts() {
    let current = project();
    let mut incoming = current.clone();
    incoming.library.favorite_paths = vec![r"C:\media\1.mp4".to_owned()];

    let merged = merge_user_editable(&current, incoming);

    assert_eq!(merged.library.favorite_paths, vec![r"C:\media\1.mp4"]);
    assert!(merged.voice.artifacts.is_empty());
    assert!(merged.voice.workflow_artifacts.is_empty());
}

#[test]
fn renderer_merge_accepts_rich_document_and_derives_plain_script() {
    let current = project();
    let mut incoming = current.clone();
    incoming.script_document = crate::domain::ScriptDocument::from_plain("Bản rich mới");
    incoming.script = "payload plain không được thắng document mới".to_owned();

    let merged = merge_user_editable(&current, incoming);

    assert_eq!(merged.script, "Bản rich mới");
    assert_eq!(merged.script_document.to_plain_text(), merged.script);
}

#[test]
fn renderer_merge_migrates_legacy_plain_edit_when_document_did_not_change() {
    let current = project();
    let mut incoming = current.clone();
    incoming.script = "Textarea bản cũ vẫn lưu được".to_owned();

    let merged = merge_user_editable(&current, incoming);

    assert_eq!(merged.script, "Textarea bản cũ vẫn lưu được");
    assert_eq!(merged.script_document.scenes.len(), 1);
    assert_eq!(merged.script_document.to_plain_text(), merged.script);
}

fn workflow(id: &str) -> StudioWorkflowSelection {
    StudioWorkflowSelection {
        definition: StudioWorkflowDefinition {
            id: id.to_owned(),
            version: 1,
            name: id.to_owned(),
            steps: vec![StudioWorkflowStep {
                id: "compose".to_owned(),
                capability: "timeline.precut.compose".to_owned(),
                config: json!({}),
            }],
        },
        inputs: json!({}),
    }
}

#[test]
fn renderer_merge_updates_selection_but_preserves_backend_run_history() {
    let mut current = project();
    current.workflow = Some(workflow("editorial-v1"));
    current.stamp_current_input_hash().expect("hash");
    current.workflow_runs.push(StudioWorkflowRunArtifact {
        id: Uuid::new_v4().to_string(),
        workflow: current.workflow.clone().unwrap(),
        input_hash: current.current_input_hash.clone(),
        status: StudioWorkflowRunStatus::Ready,
        source_bindings: Vec::new(),
        output: StudioWorkflowOutput {
            kind: "timeline-plan".to_owned(),
            payload: json!({ "scenes": [] }),
        },
        diagnostics: Vec::new(),
        created_at_ms: 1,
    });
    let mut incoming = current.clone();
    incoming.workflow = Some(workflow("social-video-v1"));
    incoming.workflow_runs.clear();

    let merged = merge_user_editable(&current, incoming);

    assert_eq!(merged.workflow.unwrap().definition.id, "social-video-v1");
    assert_eq!(merged.workflow_runs, current.workflow_runs);
}

#[test]
fn ready_director_plan_is_persistable_after_script_draft_becomes_script() {
    let original = project();
    let applied = apply_director_plan(
        original,
        plan(DirectorPlanStatus::Ready, "Kịch bản AI hoàn chỉnh"),
    )
    .expect("apply ready plan");

    assert_eq!(applied.script, "Xin chào");
    assert_eq!(applied.script_document.scenes.len(), 1);
    assert_eq!(applied.script_document.scenes[0].id, "scene-1");
    assert_eq!(applied.script_document.scenes[0].visual, "Khung hình mở");
    assert_eq!(applied.script_document.to_plain_text(), applied.script);
    assert_eq!(
        applied.current_input_hash,
        generation_input_hash(&applied).unwrap()
    );
    assert_eq!(
        applied
            .director_plan
            .as_ref()
            .unwrap()
            .generation_input_hash,
        generation_input_hash(&applied).unwrap()
    );
    assert_eq!(
        applied
            .director_plan
            .as_ref()
            .unwrap()
            .generation_input_hash,
        applied.current_input_hash
    );
    applied.validate().expect("applied project remains valid");
}

#[test]
fn clarification_plan_does_not_copy_script_draft() {
    let applied = apply_director_plan(
        project(),
        plan(DirectorPlanStatus::NeedsClarification, "Không được copy"),
    )
    .expect("apply clarification plan");

    assert!(applied.script.is_empty());
    assert_eq!(
        applied
            .director_plan
            .as_ref()
            .unwrap()
            .generation_input_hash,
        generation_input_hash(&applied).unwrap()
    );
}

#[test]
fn rerun_director_preserves_voice_artifact_history() {
    let mut current = project();
    current.director_plan = Some(plan(DirectorPlanStatus::Ready, "Bản cũ"));
    current.voice.artifacts.push(VoiceArtifact {
        scene_id: "scene-1".to_owned(),
        path: "voice-old.wav".to_owned(),
        duration_sec: 3.0,
        sha256: "1".repeat(64),
        generation_input_hash: "a".repeat(64),
        generated_at_ms: 10,
    });

    let applied = apply_director_plan(current, plan(DirectorPlanStatus::Ready, "Bản mới"))
        .expect("rerun director");

    assert_eq!(applied.voice.artifacts.len(), 1);
    assert_eq!(applied.voice.artifacts[0].path, "voice-old.wav");
}
