use super::*;
#[path = "test_support.rs"]
mod test_support;
use crate::domain::{DirectorPlan, DirectorPlanStatus, DirectorScene};
use std::sync::{Arc, Barrier};
use test_support::TestDir;

fn test_root() -> TestDir {
    TestDir::new("creator-revision-test")
}

fn create_project(store: &ProjectStore) -> CreatorProject {
    store
        .create(CreateProjectInput {
            name: "Project revision".to_owned(),
            brief: "Kiểm tra optimistic revision".to_owned(),
        })
        .expect("create project")
}

#[test]
fn stale_revision_is_rejected_without_overwriting_newer_project() {
    let root = test_root();
    let store = ProjectStore::new(root.to_path_buf());
    let created = create_project(&store);
    let mut first = created.clone();
    first.replace_script_with_plain("Bản mới");
    let saved = store
        .save_if_revision(first, created.updated_at_ms)
        .expect("first save");

    let mut stale = created.clone();
    stale.replace_script_with_plain("Bản stale");
    let error = store
        .save_if_revision(stale, created.updated_at_ms)
        .expect_err("stale save must conflict");

    assert!(matches!(
        error,
        StoreError::Conflict {
            expected,
            actual,
            ..
        } if expected == created.updated_at_ms && actual == saved.updated_at_ms
    ));
    assert_eq!(store.load(&created.id).unwrap().script, "Bản mới");
}

#[test]
fn revision_is_monotonic_when_clock_is_equal_or_moves_back() {
    assert_eq!(next_revision(Some(41), 41), 42);
    assert_eq!(next_revision(Some(41), 1), 42);

    let root = test_root();
    let store = ProjectStore::new(root.to_path_buf());
    let created = create_project(&store);
    let first = store
        .save_if_revision(created.clone(), created.updated_at_ms)
        .expect("first rapid save");
    let second = store
        .save_if_revision(first.clone(), first.updated_at_ms)
        .expect("second rapid save");

    assert!(first.updated_at_ms > created.updated_at_ms);
    assert!(second.updated_at_ms > first.updated_at_ms);
}

#[test]
fn concurrent_compare_and_save_allows_exactly_one_writer() {
    let root = test_root();
    let store = ProjectStore::new(root.to_path_buf());
    let created = create_project(&store);
    let barrier = Arc::new(Barrier::new(3));
    let handles = ["A", "B"].map(|script| {
        let root = root.to_path_buf();
        let barrier = Arc::clone(&barrier);
        let mut project = created.clone();
        project.replace_script_with_plain(script);
        std::thread::spawn(move || {
            barrier.wait();
            ProjectStore::new(root).save_if_revision(project, created.updated_at_ms)
        })
    });

    barrier.wait();
    let results = handles.map(|handle| handle.join().expect("writer thread"));
    assert_eq!(results.iter().filter(|result| result.is_ok()).count(), 1);
    assert_eq!(
        results
            .iter()
            .filter(|result| matches!(result, Err(StoreError::Conflict { .. })))
            .count(),
        1
    );
}

#[test]
fn unconditional_save_does_not_overwrite_irrecoverably_corrupt_project() {
    let root = test_root();
    let store = ProjectStore::new(root.to_path_buf());
    let project = CreatorProject::new(CreateProjectInput {
        name: "Không đè corruption".to_owned(),
        brief: "Lỗi đọc phải được trả về thay vì xem như project mới".to_owned(),
    })
    .expect("project");
    let project_dir = root.join(&project.id);
    fs::create_dir_all(&project_dir).expect("fixture dir");
    let corrupt = b"{ truncated";
    fs::write(project_dir.join("project.json"), corrupt).expect("corrupt canonical");
    fs::write(project_dir.join("project.next.json"), corrupt).expect("corrupt next");

    let error = store
        .save(project)
        .expect_err("corruption must not be overwritten");

    assert!(matches!(error, StoreError::InvalidFile { .. }));
    assert_eq!(fs::read(project_dir.join("project.json")).unwrap(), corrupt);
    assert_eq!(
        fs::read(project_dir.join("project.next.json")).unwrap(),
        corrupt
    );
}

#[test]
fn user_edit_changes_current_hash_but_preserves_stale_director_plan() {
    let root = test_root();
    let store = ProjectStore::new(root.to_path_buf());
    let mut project = create_project(&store);
    let original_hash = project.current_input_hash.clone();
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Bản AI".to_owned(),
        strategy: "Rõ ý".to_owned(),
        production_recipe: Default::default(),
        script_draft: String::new(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Mở".to_owned(),
            purpose: "Hook".to_owned(),
            narration: String::new(),
            visual_intent: "Khung hình mở".to_owned(),
            asset_uses: Vec::new(),
            duration_sec: 3.0,
            edit_notes: String::new(),
        }],
        confidence: 0.8,
        clarification: String::new(),
        generation_input_hash: original_hash.clone(),
        source_bindings: Vec::new(),
    });
    let expected = project.updated_at_ms;
    let with_plan = store
        .save_if_revision(project, expected)
        .expect("save current plan");
    let mut edited = with_plan.clone();
    edited.brief = "Brief đã đổi sau Director".to_owned();

    let saved = store
        .save_if_revision(edited, with_plan.updated_at_ms)
        .expect("save user edit");

    assert_ne!(saved.current_input_hash, original_hash);
    assert_eq!(
        saved.director_plan.unwrap().generation_input_hash,
        original_hash
    );
}
