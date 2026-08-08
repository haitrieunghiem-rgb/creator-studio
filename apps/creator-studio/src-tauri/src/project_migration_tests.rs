use super::*;
use crate::domain::{
    generation_input_hash, AspectRatio, DirectorAssetRole, MediaAsset, ProductionRecipe,
};
use serde_json::json;
use uuid::Uuid;

fn v2_value(project: &CreatorProject) -> serde_json::Value {
    let mut value = serde_json::to_value(project).expect("serialize project");
    value["schemaVersion"] = json!(PREVIOUS_PROJECT_SCHEMA_VERSION);
    value.as_object_mut().unwrap().remove("workflow");
    value.as_object_mut().unwrap().remove("workflowRuns");
    value
}

fn v3_value(project: &CreatorProject) -> serde_json::Value {
    let mut value = serde_json::to_value(project).expect("serialize project");
    value["schemaVersion"] = json!(WORKFLOW_PROJECT_SCHEMA_VERSION);
    value.as_object_mut().unwrap().remove("library");
    value["voice"]
        .as_object_mut()
        .unwrap()
        .remove("workflowArtifacts");
    value
}

fn v1_bytes(clarification: &str) -> Vec<u8> {
    let video_id = Uuid::new_v4().to_string();
    let audio_id = Uuid::new_v4().to_string();
    serde_json::to_vec_pretty(&json!({
        "schemaVersion": 1,
        "id": Uuid::new_v4().to_string(),
        "name": "Project v1",
        "brief": "Giữ nguyên hành vi bản cũ",
        "script": "Lời kể cũ",
        "libraryFolder": "C:\\media",
        "assets": [
            { "id": video_id, "path": "C:\\media\\a.mp4", "name": "a.mp4", "kind": "video", "sizeBytes": 10 },
            { "id": audio_id, "path": "C:\\media\\voice.wav", "name": "voice.wav", "kind": "audio", "sizeBytes": 20 }
        ],
        "directorPlan": {
            "projectTitle": "Bản dựng cũ",
            "strategy": "Giữ ý đồ",
            "scriptDraft": "Lời kể cũ",
            "scenes": [{
                "id": "scene-1", "title": "Mở", "purpose": "Hook",
                "narration": "Xin chào", "visualIntent": "Cận cảnh",
                "assetIds": [video_id, audio_id], "durationSec": 3, "editNotes": "Gọn"
            }],
            "confidence": 0.8,
            "clarification": clarification
        },
        "createdAtMs": 10,
        "updatedAtMs": 20
    }))
    .expect("serialize v1")
}

#[test]
fn maps_v1_defaults_and_asset_roles_without_losing_clarification() {
    let clarification = "Cần xác nhận giọng đọc nào?";
    let decoded = decode_project(&v1_bytes(clarification)).expect("migrate v1");
    let project = decoded.project;
    let plan = project.director_plan.expect("plan");

    assert_eq!(
        project_version(&v1_bytes(clarification)).unwrap(),
        LEGACY_PROJECT_SCHEMA_VERSION
    );
    assert_eq!(project.schema_version, PROJECT_SCHEMA_VERSION);
    assert_eq!(project.output_spec.aspect_ratio, AspectRatio::Portrait);
    assert_eq!(project.script_document.version, 1);
    assert_eq!(project.script_document.scenes.len(), 1);
    assert_eq!(project.script_document.scenes[0].narration, "Lời kể cũ");
    assert_eq!(project.script_document.to_plain_text(), project.script);
    assert_eq!(project.voice.settings.model, "speech-2.8-hd");
    assert_eq!(plan.status, DirectorPlanStatus::NeedsClarification);
    assert_eq!(plan.clarification, clarification);
    assert_eq!(plan.generation_input_hash.len(), 64);
    assert_eq!(plan.production_recipe, ProductionRecipe::default());
    assert_eq!(plan.scenes[0].asset_uses[0].role, DirectorAssetRole::Visual);
    assert!(plan.scenes[0].asset_uses[0].r#loop);
    assert_eq!(plan.scenes[0].asset_uses[1].role, DirectorAssetRole::Audio);
    assert!(!plan.scenes[0].asset_uses[1].r#loop);
}

#[test]
fn fills_missing_v2_current_input_hash_in_memory() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v2 cũ".to_owned(),
        brief: "Được tạo trước khi có currentInputHash".to_owned(),
    })
    .expect("project");
    let mut value = v2_value(&project);
    value.as_object_mut().unwrap().remove("currentInputHash");

    let decoded = decode_project(&serde_json::to_vec(&value).unwrap()).expect("decode old v2");

    assert_eq!(
        decoded.project.current_input_hash,
        generation_input_hash(&decoded.project).unwrap()
    );
}

#[test]
fn hydrates_missing_v2_script_document_from_plain_script_without_changing_ai_input() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v2 plain cũ".to_owned(),
        brief: "Project tồn tại trước ScriptDocument v1".to_owned(),
    })
    .expect("project");
    let mut value = v2_value(&project);
    value["script"] = json!("Dòng một\n\nDòng hai <đúng>");
    value.as_object_mut().unwrap().remove("scriptDocument");
    value.as_object_mut().unwrap().remove("currentInputHash");

    let decoded = decode_project(&serde_json::to_vec(&value).unwrap()).expect("decode old v2");

    assert_eq!(decoded.project.script_document.version, 1);
    assert_eq!(decoded.project.script_document.scenes.len(), 1);
    assert_eq!(
        decoded.project.script_document.scenes[0].narration,
        "Dòng một\n\nDòng hai <đúng>"
    );
    assert_eq!(
        decoded.project.script_document.to_plain_text(),
        decoded.project.script
    );
    assert_eq!(
        decoded.project.current_input_hash,
        generation_input_hash(&decoded.project).unwrap()
    );
}

#[test]
fn hydrates_missing_v2_script_document_from_ready_director_scenes_when_plain_is_empty() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v2 plan cũ".to_owned(),
        brief: "Project AI đã dựng scene nhưng chưa có plain script".to_owned(),
    })
    .expect("project");
    let mut value = v2_value(&project);
    value.as_object_mut().unwrap().remove("scriptDocument");
    value["directorPlan"] = json!({
        "status": "ready",
        "projectTitle": "Bản dựng cũ",
        "strategy": "Giữ scene",
        "productionRecipe": ProductionRecipe::default(),
        "scriptDraft": "Bản nháp tổng",
        "scenes": [{
            "id": "scene-1", "title": "Mở", "purpose": "Hook",
            "narration": "Lời scene thật", "visualIntent": "Cận cảnh",
            "assetUses": [], "durationSec": 3.0, "editNotes": ""
        }],
        "confidence": 0.8,
        "clarification": "",
        "generationInputHash": project.current_input_hash,
        "sourceBindings": []
    });

    let decoded = decode_project(&serde_json::to_vec(&value).unwrap()).expect("decode old v2 plan");

    assert_eq!(decoded.project.script, "Lời scene thật");
    assert_eq!(decoded.project.script_document.scenes[0].id, "scene-1");
    assert_eq!(decoded.project.script_document.scenes[0].visual, "Cận cảnh");
    assert_eq!(
        decoded.project.director_plan.unwrap().generation_input_hash,
        decoded.project.current_input_hash
    );
}

#[test]
fn v2_plan_missing_production_recipe_uses_stable_legacy_defaults() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v2 recipe cũ".to_owned(),
        brief: "Plan persisted trước khi productionRecipe tồn tại".to_owned(),
    })
    .expect("project");
    let mut value = v2_value(&project);
    value["directorPlan"] = json!({
        "status": "ready",
        "projectTitle": "Bản dựng cũ",
        "strategy": "Giữ hành vi cũ",
        "scriptDraft": "",
        "scenes": [{
            "id": "scene-1",
            "title": "Mở",
            "purpose": "Hook",
            "narration": "",
            "visualIntent": "Khung hình sạch",
            "assetUses": [],
            "durationSec": 3.0,
            "editNotes": ""
        }],
        "confidence": 0.8,
        "clarification": "",
        "generationInputHash": project.current_input_hash
    });

    let decoded = decode_project(&serde_json::to_vec(&value).unwrap()).expect("decode old v2");

    assert_eq!(
        decoded.project.director_plan.unwrap().production_recipe,
        ProductionRecipe::default()
    );
    assert_eq!(decoded.project.schema_version, PROJECT_SCHEMA_VERSION);
}

#[test]
fn v2_ready_plan_with_media_but_missing_source_bindings_remains_loadable() {
    let mut project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v2 chưa khóa nguồn".to_owned(),
        brief: "Bản cũ phải đọc được nhưng runtime sẽ yêu cầu dựng lại".to_owned(),
    })
    .expect("project");
    let asset = MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: "C:\\media\\legacy.mp4".to_owned(),
        name: "legacy.mp4".to_owned(),
        kind: "video".to_owned(),
        size_bytes: 10,
    };
    project.assets.push(asset.clone());
    project.stamp_current_input_hash().unwrap();
    let mut value = v2_value(&project);
    value["directorPlan"] = json!({
        "status": "ready",
        "projectTitle": "Bản dựng cũ",
        "strategy": "Giữ để người dùng dựng lại",
        "productionRecipe": ProductionRecipe::default(),
        "scriptDraft": "",
        "scenes": [{
            "id": "scene-1", "title": "Mở", "purpose": "Hook", "narration": "",
            "visualIntent": "Cảnh cũ",
            "assetUses": [{
                "assetId": asset.id, "role": "visual", "sourceStartSec": 0,
                "sourceEndSec": null, "gainDb": 0, "loop": true
            }],
            "durationSec": 3.0, "editNotes": ""
        }],
        "confidence": 0.8,
        "clarification": "",
        "generationInputHash": project.current_input_hash
    });

    let decoded = decode_project(&serde_json::to_vec(&value).unwrap()).expect("decode old v2");

    assert!(decoded
        .project
        .director_plan
        .unwrap()
        .source_bindings
        .is_empty());
}

#[test]
fn migrates_v2_to_v3_without_invalidating_current_artifacts_when_no_workflow_is_selected() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v2 sang v3".to_owned(),
        brief: "Thêm workflow kernel nhưng giữ artifact hiện tại hợp lệ".to_owned(),
    })
    .expect("project");
    let expected_hash = project.current_input_hash.clone();

    let decoded =
        decode_project(&serde_json::to_vec(&v2_value(&project)).unwrap()).expect("migrate v2");

    assert_eq!(decoded.project.schema_version, PROJECT_SCHEMA_VERSION);
    assert_eq!(decoded.project.current_input_hash, expected_hash);
    assert!(decoded.project.workflow.is_none());
    assert!(decoded.project.workflow_runs.is_empty());
}

#[test]
fn migrates_v3_to_v4_with_empty_library_and_workflow_voice_state() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v3 sang v4".to_owned(),
        brief: "Thêm metadata Library và voice workflow".to_owned(),
    })
    .expect("project");
    let expected_hash = project.current_input_hash.clone();

    let decoded =
        decode_project(&serde_json::to_vec(&v3_value(&project)).unwrap()).expect("migrate v3");

    assert_eq!(decoded.project.schema_version, PROJECT_SCHEMA_VERSION);
    assert_eq!(decoded.project.current_input_hash, expected_hash);
    assert!(decoded.project.library.favorite_paths.is_empty());
    assert!(decoded.project.voice.workflow_artifacts.is_empty());
}

#[test]
fn migrates_v4_to_v5_with_empty_script_parity_fields_without_hash_drift() {
    let project = CreatorProject::new(crate::domain::CreateProjectInput {
        name: "Project v4 sang v5".to_owned(),
        brief: "Thêm source và short theo scene".to_owned(),
    })
    .expect("project");
    let expected_hash = project.current_input_hash.clone();
    let mut value = serde_json::to_value(&project).expect("serialize project");
    value["schemaVersion"] = serde_json::json!(crate::domain::LIBRARY_PROJECT_SCHEMA_VERSION);

    let decoded = decode_project(&serde_json::to_vec(&value).unwrap()).expect("migrate v4");

    assert_eq!(decoded.project.schema_version, PROJECT_SCHEMA_VERSION);
    assert_eq!(decoded.project.current_input_hash, expected_hash);
    assert!(decoded.project.script_document.scenes.is_empty());
}
