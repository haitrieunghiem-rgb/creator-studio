use super::*;
use serde_json::json;

fn selection(target_duration_sec: u64) -> StudioWorkflowSelection {
    StudioWorkflowSelection {
        definition: StudioWorkflowDefinition {
            id: "editorial-v1".to_owned(),
            version: 1,
            name: "Editorial deterministic".to_owned(),
            steps: vec![StudioWorkflowStep {
                id: "compose".to_owned(),
                capability: "timeline.precut.compose".to_owned(),
                config: json!({ "targetDurationSec": target_duration_sec }),
            }],
        },
        inputs: json!({ "sectionCount": 6 }),
    }
}

#[test]
fn project_v3_starts_without_a_selected_workflow_or_run_history() {
    let project = CreatorProject::new(CreateProjectInput {
        name: "Workflow kernel".to_owned(),
        brief: "Project mới chưa chọn workflow dựng".to_owned(),
    })
    .expect("project");

    assert_eq!(project.schema_version, PROJECT_SCHEMA_VERSION);
    assert!(project.workflow.is_none());
    assert!(project.workflow_runs.is_empty());
}

#[test]
fn workflow_selection_changes_input_hash_but_run_history_does_not() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Workflow hash".to_owned(),
        brief: "Config dựng là input, lịch sử run chỉ là artifact".to_owned(),
    })
    .expect("project");
    let base_hash = project.current_input_hash.clone();

    project.workflow = Some(selection(60));
    project.stamp_current_input_hash().expect("workflow hash");
    let workflow_hash = project.current_input_hash.clone();
    assert_ne!(workflow_hash, base_hash);

    project.workflow_runs.push(StudioWorkflowRunArtifact {
        id: Uuid::new_v4().to_string(),
        workflow: project.workflow.clone().unwrap(),
        input_hash: workflow_hash.clone(),
        status: StudioWorkflowRunStatus::Ready,
        source_bindings: Vec::new(),
        output: StudioWorkflowOutput {
            kind: "timeline-plan".to_owned(),
            payload: json!({ "scenes": [] }),
        },
        diagnostics: Vec::new(),
        created_at_ms: 1,
    });

    assert_eq!(generation_input_hash(&project).unwrap(), workflow_hash);
    project.validate().expect("valid current artifact");
}

#[test]
fn workflow_validation_rejects_duplicate_steps_and_non_object_payload() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Workflow validation".to_owned(),
        brief: "Khóa definition và output ở trust boundary".to_owned(),
    })
    .expect("project");
    let mut selected = selection(60);
    selected
        .definition
        .steps
        .push(selected.definition.steps[0].clone());
    project.workflow = Some(selected);
    project.stamp_current_input_hash().expect("hash");
    assert!(project.validate().unwrap_err().contains("step id"));

    project.workflow = Some(selection(60));
    project.stamp_current_input_hash().expect("hash");
    project.workflow_runs.push(StudioWorkflowRunArtifact {
        id: Uuid::new_v4().to_string(),
        workflow: project.workflow.clone().unwrap(),
        input_hash: project.current_input_hash.clone(),
        status: StudioWorkflowRunStatus::Ready,
        source_bindings: Vec::new(),
        output: StudioWorkflowOutput {
            kind: "timeline-plan".to_owned(),
            payload: json!(["không phải object"]),
        },
        diagnostics: Vec::new(),
        created_at_ms: 1,
    });
    assert!(project.validate().unwrap_err().contains("payload"));
}

#[test]
fn workflow_artifact_wire_shape_is_stable_and_self_contained() {
    let artifact = StudioWorkflowRunArtifact {
        id: Uuid::new_v4().to_string(),
        workflow: selection(60),
        input_hash: "a".repeat(64),
        status: StudioWorkflowRunStatus::Ready,
        source_bindings: Vec::new(),
        output: StudioWorkflowOutput {
            kind: "timeline-plan".to_owned(),
            payload: json!({ "scenes": [] }),
        },
        diagnostics: vec!["deterministic".to_owned()],
        created_at_ms: 1,
    };

    let value = serde_json::to_value(artifact).expect("wire value");

    assert_eq!(value["status"], "ready");
    assert_eq!(value["workflow"]["definition"]["id"], "editorial-v1");
    assert_eq!(value["workflow"]["definition"]["version"], 1);
    assert_eq!(value["output"]["kind"], "timeline-plan");
    assert!(value["output"]["payload"].is_object());
    assert_eq!(value["inputHash"].as_str().unwrap().len(), 64);
}
