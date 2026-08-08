use crate::domain::{
    CreateProjectInput, DirectorPlan, DirectorPlanStatus, DirectorScene,
};
#[path = "test_support.rs"]
mod test_support;
use crate::source_binding_commands::verify_authoritative_sources;
use crate::store::ProjectStore;
use test_support::TestDir;

fn test_store() -> (TestDir, ProjectStore) {
    let root = TestDir::new("creator-source-command");
    let store = ProjectStore::new(root.join("projects"));
    (root, store)
}

#[test]
fn public_source_verify_keeps_director_path() {
    let (_root, store) = test_store();
    let mut project = store
        .create(CreateProjectInput {
            name: "Director source verify".to_owned(),
            brief: "Luồng Director cũ vẫn đi qua public command".to_owned(),
        })
        .expect("create");
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Director".to_owned(),
        strategy: "Không media".to_owned(),
        production_recipe: Default::default(),
        script_draft: String::new(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Mở".to_owned(),
            purpose: "Test".to_owned(),
            narration: String::new(),
            visual_intent: "Title card".to_owned(),
            asset_uses: Vec::new(),
            duration_sec: 1.0,
            edit_notes: String::new(),
        }],
        confidence: 1.0,
        clarification: String::new(),
        generation_input_hash: project.current_input_hash.clone(),
        source_bindings: Vec::new(),
    });
    let revision = project.updated_at_ms;
    let saved = store.save_if_revision(project, revision).expect("save");

    verify_authoritative_sources(&store, &saved.id, saved.updated_at_ms)
        .expect("Director verification");
}
