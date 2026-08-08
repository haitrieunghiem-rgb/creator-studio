use super::*;
#[path = "test_support.rs"]
mod test_support;
use crate::domain::{CreateProjectInput, DirectorAssetRole, DirectorAssetUse, DirectorScene};
use std::fs;
use test_support::TestDir;
use uuid::Uuid;

fn fixture_file(root: &TestDir, label: &str, bytes: &[u8]) -> PathBuf {
    let path = root.join(label);
    fs::write(&path, bytes).expect("fixture media");
    path.canonicalize().expect("canonical fixture")
}

fn asset(path: &Path, kind: &str) -> MediaAsset {
    let canonical = path.canonicalize().expect("canonical asset");
    MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: canonical.to_string_lossy().into_owned(),
        name: canonical
            .file_name()
            .unwrap()
            .to_string_lossy()
            .into_owned(),
        kind: kind.to_owned(),
        size_bytes: canonical.metadata().unwrap().len(),
    }
}

fn ready_project(assets: Vec<MediaAsset>, referenced_ids: &[String]) -> CreatorProject {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Source binding".to_owned(),
        brief: "Khóa chính xác media mà AI Director đã chọn".to_owned(),
    })
    .expect("project");
    project.assets = assets;
    project.stamp_current_input_hash().expect("input hash");
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Bản dựng".to_owned(),
        strategy: "Dùng nguồn đã kiểm chứng".to_owned(),
        production_recipe: Default::default(),
        script_draft: String::new(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Cảnh".to_owned(),
            purpose: "Kiểm thử".to_owned(),
            narration: String::new(),
            visual_intent: "Nguồn thật".to_owned(),
            asset_uses: referenced_ids
                .iter()
                .map(|asset_id| DirectorAssetUse {
                    asset_id: asset_id.clone(),
                    role: DirectorAssetRole::Visual,
                    source_start_sec: 0.0,
                    source_end_sec: None,
                    gain_db: 0.0,
                    r#loop: true,
                })
                .collect(),
            duration_sec: 3.0,
            edit_notes: String::new(),
        }],
        confidence: 0.9,
        clarification: String::new(),
        generation_input_hash: project.current_input_hash.clone(),
        source_bindings: Vec::new(),
    });
    project
}

fn bind(project: &mut CreatorProject) {
    let bindings = bind_ready_plan_sources(project, project.director_plan.as_ref().unwrap())
        .expect("bindings");
    project.director_plan.as_mut().unwrap().source_bindings = bindings;
}

#[test]
fn generic_workflow_binding_uses_only_declared_catalog_assets() {
    let root = TestDir::new("creator-source-binding");
    let first = asset(&fixture_file(&root, "workflow-a.mp4", b"first"), "video");
    let second = asset(&fixture_file(&root, "workflow-b.mp4", b"second"), "video");
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Workflow sources".to_owned(),
        brief: "Khóa source không phụ thuộc DirectorPlan".to_owned(),
    })
    .expect("project");
    project.assets = vec![first.clone(), second.clone()];
    project.stamp_current_input_hash().expect("hash");

    let bindings = bind_project_asset_sources(&project, &[second.id.clone(), first.id.clone()])
        .expect("workflow bindings");

    assert_eq!(bindings.len(), 2);
    assert!(bindings[0].asset_id < bindings[1].asset_id);
    verify_project_asset_source_bindings(&project, &bindings).expect("verified");
}

#[test]
fn binds_only_exact_referenced_set_in_deterministic_order() {
    let root = TestDir::new("creator-source-binding");
    let first = asset(&fixture_file(&root, "a.mp4", b"first"), "video");
    let second = asset(&fixture_file(&root, "b.mp4", b"second"), "video");
    let missing = MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: fixture_file(&root, "missing.mp4", b"gone")
            .with_file_name("never-created.mp4")
            .to_string_lossy()
            .into_owned(),
        name: "never-created.mp4".to_owned(),
        kind: "video".to_owned(),
        size_bytes: 99,
    };
    let mut project = ready_project(
        vec![first.clone(), missing, second.clone()],
        &[second.id.clone(), first.id.clone(), second.id.clone()],
    );

    bind(&mut project);

    let bindings = &project.director_plan.as_ref().unwrap().source_bindings;
    assert_eq!(bindings.len(), 2);
    assert!(bindings[0].asset_id < bindings[1].asset_id);
    verify_ready_plan_source_bindings(&project).expect("verified");
}

#[test]
fn accepts_empty_binding_when_plan_references_no_media() {
    let project = ready_project(Vec::new(), &[]);
    verify_ready_plan_source_bindings(&project).expect("empty binding is valid");
}

#[test]
fn missing_binding_has_actionable_recovery() {
    let root = TestDir::new("creator-source-binding");
    let media = asset(&fixture_file(&root, "clip.mp4", b"clip"), "video");
    let project = ready_project(vec![media.clone()], &[media.id]);

    let error = verify_ready_plan_source_bindings(&project).expect_err("missing binding");

    assert!(error.contains("Quét lại"));
    assert!(error.contains("Tự dựng lại"));
}

#[test]
fn rejects_duplicate_or_extra_binding() {
    let root = TestDir::new("creator-source-binding");
    let media = asset(&fixture_file(&root, "clip.mp4", b"clip"), "video");
    let mut project = ready_project(vec![media.clone()], &[media.id.clone()]);
    bind(&mut project);
    let duplicate = project.director_plan.as_ref().unwrap().source_bindings[0].clone();
    project
        .director_plan
        .as_mut()
        .unwrap()
        .source_bindings
        .push(duplicate);

    assert!(verify_ready_plan_source_bindings(&project)
        .unwrap_err()
        .contains("trùng"));
}

#[test]
fn rejects_extra_binding_outside_referenced_set() {
    let root = TestDir::new("creator-source-binding");
    let media = asset(&fixture_file(&root, "clip.mp4", b"clip"), "video");
    let mut project = ready_project(vec![media.clone()], &[media.id.clone()]);
    bind(&mut project);
    let mut extra = project.director_plan.as_ref().unwrap().source_bindings[0].clone();
    extra.asset_id = Uuid::new_v4().to_string();
    project
        .director_plan
        .as_mut()
        .unwrap()
        .source_bindings
        .push(extra);

    assert!(verify_ready_plan_source_bindings(&project)
        .unwrap_err()
        .contains("chính xác"));
}

#[test]
fn rejects_missing_file_with_actionable_recovery() {
    let root = TestDir::new("creator-source-binding");
    let absent = fixture_file(&root, "exists.mp4", b"fixture").with_file_name("absent.mp4");
    let media = MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: absent.to_string_lossy().into_owned(),
        name: "absent.mp4".to_owned(),
        kind: "video".to_owned(),
        size_bytes: 7,
    };
    let project = ready_project(vec![media.clone()], &[media.id]);

    let error = bind_ready_plan_sources(&project, project.director_plan.as_ref().unwrap())
        .expect_err("missing file");
    assert!(error.contains("Quét lại"));
    assert!(error.contains("Tự dựng lại"));
}

#[test]
fn rejects_persisted_size_or_mtime_drift() {
    let root = TestDir::new("creator-source-binding");
    let media = asset(&fixture_file(&root, "clip.mp4", b"clip"), "video");
    let mut project = ready_project(vec![media.clone()], &[media.id]);
    bind(&mut project);
    project.director_plan.as_mut().unwrap().source_bindings[0].modified_at_ms += 1;

    assert!(verify_ready_plan_source_bindings(&project)
        .unwrap_err()
        .contains("thay đổi"));
}

#[test]
fn rejects_same_size_content_drift_by_hash() {
    let root = TestDir::new("creator-source-binding");
    let path = fixture_file(&root, "clip.mp4", b"AAAA");
    let media = asset(&path, "video");
    let mut project = ready_project(vec![media.clone()], &[media.id]);
    bind(&mut project);
    fs::write(&path, b"BBBB").expect("rewrite same-size media");

    let error = verify_ready_plan_source_bindings(&project).expect_err("hash drift");
    assert!(error.contains("thay đổi"));
}

#[test]
fn rejects_source_size_drift() {
    let root = TestDir::new("creator-source-binding");
    let path = fixture_file(&root, "clip.mp4", b"short");
    let media = asset(&path, "video");
    let mut project = ready_project(vec![media.clone()], &[media.id]);
    bind(&mut project);
    fs::write(&path, b"longer bytes").expect("grow source media");

    let error = verify_ready_plan_source_bindings(&project).expect_err("size drift");
    assert!(error.contains("Quét lại"));
}

#[test]
fn rejects_catalog_path_swap_after_binding() {
    let root = TestDir::new("creator-source-binding");
    let first_path = fixture_file(&root, "first.mp4", b"same");
    let second_path = fixture_file(&root, "second.mp4", b"same");
    let media = asset(&first_path, "video");
    let mut project = ready_project(vec![media.clone()], &[media.id]);
    bind(&mut project);
    project.assets[0].path = second_path.to_string_lossy().into_owned();
    project.assets[0].name = "second.mp4".to_owned();

    let error = verify_ready_plan_source_bindings(&project).expect_err("path swap");
    assert!(error.contains("thay đổi"));
}

#[test]
fn rejects_nonregular_path() {
    let directory = TestDir::new("creator-source-dir");
    let media = MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: directory
            .canonicalize()
            .unwrap()
            .to_string_lossy()
            .into_owned(),
        name: "not-a-file".to_owned(),
        kind: "video".to_owned(),
        size_bytes: 1,
    };
    let project = ready_project(vec![media.clone()], &[media.id]);

    assert!(
        bind_ready_plan_sources(&project, project.director_plan.as_ref().unwrap())
            .unwrap_err()
            .contains("file thường")
    );
}

#[cfg(windows)]
#[test]
fn rejects_symlink_when_windows_allows_fixture_creation() {
    use std::os::windows::fs::symlink_file;
    let root = TestDir::new("creator-source-binding");
    let target = fixture_file(&root, "target.mp4", b"target");
    let link = target.with_file_name(format!("link-{}.mp4", Uuid::new_v4()));
    if symlink_file(&target, &link).is_err() {
        return;
    }
    let media = MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: link.to_string_lossy().into_owned(),
        name: "link.mp4".to_owned(),
        kind: "video".to_owned(),
        size_bytes: target.metadata().unwrap().len(),
    };
    let project = ready_project(vec![media.clone()], &[media.id]);

    assert!(
        bind_ready_plan_sources(&project, project.director_plan.as_ref().unwrap())
            .unwrap_err()
            .contains("symlink")
    );
}
