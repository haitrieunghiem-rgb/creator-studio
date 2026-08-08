use super::*;
#[path = "test_support.rs"]
mod test_support;
use crate::domain::{
    LIBRARY_PROJECT_SCHEMA_VERSION, PREVIOUS_PROJECT_SCHEMA_VERSION,
    WORKFLOW_PROJECT_SCHEMA_VERSION,
};
use serde_json::json;
use test_support::TestDir;

fn migration_test_root() -> TestDir {
    TestDir::new("creator-v2-backup")
}

#[test]
fn first_v3_save_keeps_exact_one_time_v2_backup() {
    let root = migration_test_root();
    let project = CreatorProject::new(CreateProjectInput {
        name: "Project v2 backup".to_owned(),
        brief: "Giữ nguyên source trước migration workflow kernel".to_owned(),
    })
    .expect("project");
    let project_dir = root.join(&project.id);
    fs::create_dir_all(&project_dir).expect("project dir");
    let mut value = serde_json::to_value(&project).expect("serialize project");
    value["schemaVersion"] = json!(PREVIOUS_PROJECT_SCHEMA_VERSION);
    value.as_object_mut().unwrap().remove("workflow");
    value.as_object_mut().unwrap().remove("workflowRuns");
    let original = serde_json::to_vec_pretty(&value).expect("serialize v2");
    fs::write(project_dir.join("project.json"), &original).expect("write v2");
    let store = ProjectStore::new(root.to_path_buf());

    let migrated = store.load(&project.id).expect("load v2");
    let mut saved = store.save(migrated).expect("first v3 save");
    let backup_path = project_dir.join("project.v2.json");
    assert_eq!(fs::read(&backup_path).expect("v2 backup"), original);

    saved.brief = "Lần lưu v3 thứ hai".to_owned();
    store.save(saved).expect("second v3 save");
    assert_eq!(fs::read(backup_path).expect("stable v2 backup"), original);
}

#[test]
fn first_v4_save_keeps_exact_one_time_v3_backup() {
    let root = migration_test_root();
    let project = CreatorProject::new(CreateProjectInput {
        name: "Project v3 backup".to_owned(),
        brief: "Giữ source trước migration Library và workflow voice".to_owned(),
    })
    .expect("project");
    let project_dir = root.join(&project.id);
    fs::create_dir_all(&project_dir).expect("project dir");
    let mut value = serde_json::to_value(&project).expect("serialize project");
    value["schemaVersion"] = json!(WORKFLOW_PROJECT_SCHEMA_VERSION);
    value.as_object_mut().unwrap().remove("library");
    value["voice"]
        .as_object_mut()
        .unwrap()
        .remove("workflowArtifacts");
    let original = serde_json::to_vec_pretty(&value).expect("serialize v3");
    fs::write(project_dir.join("project.json"), &original).expect("write v3");
    let store = ProjectStore::new(root.to_path_buf());

    let migrated = store.load(&project.id).expect("load v3");
    let mut saved = store.save(migrated).expect("first v4 save");
    let backup_path = project_dir.join("project.v3.json");
    assert_eq!(fs::read(&backup_path).expect("v3 backup"), original);

    saved.brief = "Lần lưu v4 thứ hai".to_owned();
    store.save(saved).expect("second v4 save");
    assert_eq!(fs::read(backup_path).expect("stable v3 backup"), original);
}

#[test]
fn first_v5_save_keeps_exact_one_time_v4_backup() {
    let root = migration_test_root();
    let project = CreatorProject::new(CreateProjectInput {
        name: "Project v4 backup".to_owned(),
        brief: "Giữ source trước migration parity Kịch bản".to_owned(),
    })
    .expect("project");
    let project_dir = root.join(&project.id);
    fs::create_dir_all(&project_dir).expect("project dir");
    let mut value = serde_json::to_value(&project).expect("serialize project");
    value["schemaVersion"] = json!(LIBRARY_PROJECT_SCHEMA_VERSION);
    let original = serde_json::to_vec_pretty(&value).expect("serialize v4");
    fs::write(project_dir.join("project.json"), &original).expect("write v4");
    let store = ProjectStore::new(root.to_path_buf());

    let migrated = store.load(&project.id).expect("load v4");
    store.save(migrated).expect("first v5 save");

    assert_eq!(
        fs::read(project_dir.join("project.v4.json")).expect("v4 backup"),
        original,
    );
}
