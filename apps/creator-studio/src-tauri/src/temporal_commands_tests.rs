use super::{commit_temporal_plan, validate_uuid};
#[path = "test_support.rs"]
mod test_support;
use crate::domain::{
    CreateProjectInput, CreatorProject, DirectorPlan, DirectorPlanStatus, DirectorScene,
};
use crate::store::ProjectStore;
use test_support::TestDir;
use uuid::Uuid;

fn store(label: &str) -> (TestDir, ProjectStore) {
    let root = TestDir::new(&format!("creator-temporal-command-{label}"));
    let store = ProjectStore::new(root.to_path_buf());
    (root, store)
}

fn ready_project() -> CreatorProject {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Temporal command".to_owned(),
        brief: "Chỉ cập nhật DirectorPlan authoritative".to_owned(),
    })
    .unwrap();
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Temporal command".to_owned(),
        strategy: "Overview".to_owned(),
        production_recipe: Default::default(),
        script_draft: "Lời kể".to_owned(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Mở đầu".to_owned(),
            purpose: "Thu hút".to_owned(),
            narration: "Lời kể".to_owned(),
            visual_intent: "Chủ thể rõ".to_owned(),
            asset_uses: Vec::new(),
            duration_sec: 3.0,
            edit_notes: String::new(),
        }],
        confidence: 0.8,
        clarification: String::new(),
        generation_input_hash: project.current_input_hash.clone(),
        source_bindings: Vec::new(),
    });
    project.validate().unwrap();
    project
}

#[test]
fn commit_saves_only_returned_plan_and_preserves_generation_contract() {
    let (_root, store) = store("commit");
    let saved = store.save(ready_project()).unwrap();
    let mut plan = saved.director_plan.clone().unwrap();
    plan.strategy = "Temporal refined".to_owned();

    let committed =
        commit_temporal_plan(&store, &saved.id, saved.updated_at_ms, plan.clone()).unwrap();

    assert_eq!(committed.director_plan, Some(plan));
    assert_eq!(committed.current_input_hash, saved.current_input_hash);
    assert_eq!(
        committed
            .director_plan
            .as_ref()
            .unwrap()
            .generation_input_hash,
        saved.current_input_hash
    );
    assert_eq!(committed.name, saved.name);
    assert_eq!(committed.brief, saved.brief);
    assert_eq!(committed.voice, saved.voice);
    assert!(committed.updated_at_ms > saved.updated_at_ms);
}

#[test]
fn stale_revision_rejects_without_mutating_newer_project() {
    let (_root, store) = store("cas");
    let saved = store.save(ready_project()).unwrap();
    let refined = saved.director_plan.clone().unwrap();
    let mut concurrent = saved.clone();
    concurrent.brief = "Brief mới hơn".to_owned();
    let latest = store.save(concurrent).unwrap();

    let error = commit_temporal_plan(&store, &saved.id, saved.updated_at_ms, refined)
        .expect_err("stale command must conflict");

    assert!(error.contains("đã thay đổi"));
    assert_eq!(store.load(&saved.id).unwrap().brief, latest.brief);
    assert_eq!(
        store.load(&saved.id).unwrap().updated_at_ms,
        latest.updated_at_ms
    );
}

#[test]
fn command_rejects_non_uuid_ids() {
    assert!(validate_uuid(&Uuid::new_v4().to_string()).is_ok());
    assert!(validate_uuid("../project").is_err());
    assert!(validate_uuid("project-1").is_err());
}
