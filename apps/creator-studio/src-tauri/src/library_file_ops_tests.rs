use crate::domain::{CreateProjectInput, MediaAsset};
#[path = "test_support.rs"]
mod test_support;
use crate::library_file_ops::{
    rename_library_asset, soft_delete_library_asset, LibraryRenameInput, LibrarySoftDeleteInput,
};
use crate::store::ProjectStore;
use std::fs;
use test_support::TestDir;
use uuid::Uuid;

fn fixture() -> (TestDir, ProjectStore, crate::domain::CreatorProject) {
    let root = TestDir::new("creator-library-ops");
    let media = root.join("media");
    fs::create_dir_all(&media).unwrap();
    let source = media.join("clip.mp4");
    fs::write(&source, b"video").unwrap();
    let store = ProjectStore::new(root.join("projects"));
    let mut project = store
        .create(CreateProjectInput {
            name: "Library ops".into(),
            brief: String::new(),
        })
        .unwrap();
    project.library_folder = Some(media.canonicalize().unwrap().to_string_lossy().into_owned());
    project.assets = vec![MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: source
            .canonicalize()
            .unwrap()
            .to_string_lossy()
            .into_owned(),
        name: "clip.mp4".into(),
        kind: "video".into(),
        size_bytes: 5,
    }];
    project.library.favorite_paths = vec![project.assets[0].path.clone()];
    project.stamp_current_input_hash().unwrap();
    let revision = project.updated_at_ms;
    let project = store.save_if_revision(project, revision).unwrap();
    (root, store, project)
}

#[test]
fn rename_updates_catalog_favorite_and_preserves_extension() {
    let (_root, store, project) = fixture();
    let asset_id = project.assets[0].id.clone();
    let renamed = rename_library_asset(
        &store,
        LibraryRenameInput {
            project_id: project.id.clone(),
            expected_updated_at_ms: project.updated_at_ms,
            asset_id: asset_id.clone(),
            new_name: "clip-moi.mp4".into(),
        },
    )
    .unwrap();

    assert_eq!(renamed.assets[0].name, "clip-moi.mp4");
    assert!(renamed.assets[0].path.ends_with("clip-moi.mp4"));
    assert_eq!(
        renamed.library.favorite_paths,
        vec![renamed.assets[0].path.clone()]
    );
    let invalid = rename_library_asset(
        &store,
        LibraryRenameInput {
            project_id: renamed.id.clone(),
            expected_updated_at_ms: renamed.updated_at_ms,
            asset_id,
            new_name: "clip-moi.exe".into(),
        },
    )
    .unwrap_err();
    assert!(invalid.contains("phần mở rộng"));
}

#[test]
fn soft_delete_moves_to_project_trash_and_removes_catalog_entry() {
    let (root, store, project) = fixture();
    let source = project.assets[0].path.clone();
    let updated = soft_delete_library_asset(
        &store,
        LibrarySoftDeleteInput {
            project_id: project.id.clone(),
            expected_updated_at_ms: project.updated_at_ms,
            asset_id: project.assets[0].id.clone(),
        },
    )
    .unwrap();

    assert!(updated.assets.is_empty());
    assert!(updated.library.favorite_paths.is_empty());
    assert!(!std::path::Path::new(&source).exists());
    assert_eq!(
        fs::read_dir(root.join("media").join(".creator-trash"))
            .unwrap()
            .count(),
        1
    );
}
