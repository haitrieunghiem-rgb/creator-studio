use crate::domain::{CreateProjectInput, CreatorProject, MediaAsset};
#[path = "test_support.rs"]
mod test_support;
use crate::library_media_ops::{
    concat_manifest, validate_media_operation, LibraryMediaOperationInput,
};
use std::fs;
use test_support::TestDir;
use uuid::Uuid;

fn project(kinds: &[&str]) -> (TestDir, CreatorProject) {
    let root = TestDir::new("creator-media-op");
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Media op".into(),
        brief: String::new(),
    })
    .unwrap();
    project.library_folder = Some(root.to_string_lossy().into_owned());
    for (index, kind) in kinds.iter().enumerate() {
        let extension = if *kind == "video" { "mp4" } else { "png" };
        let path = root.join(format!("{index}.{extension}"));
        fs::write(&path, b"fixture").unwrap();
        project.assets.push(MediaAsset {
            id: Uuid::new_v4().to_string(),
            path: path.canonicalize().unwrap().to_string_lossy().into_owned(),
            name: format!("{index}.{extension}"),
            kind: (*kind).into(),
            size_bytes: 7,
        });
    }
    project.stamp_current_input_hash().unwrap();
    (root, project)
}

#[test]
fn concat_accepts_unique_catalog_videos_and_rejects_mixed_media() {
    let (_root, project) = project(&["video", "video", "image"]);
    let input = |ids: Vec<String>| LibraryMediaOperationInput {
        project_id: project.id.clone(),
        expected_updated_at_ms: project.updated_at_ms,
        asset_ids: ids,
        mode: "concat".into(),
        custom_name: None,
    };
    let valid = input(
        project.assets[..2]
            .iter()
            .map(|asset| asset.id.clone())
            .collect(),
    );
    assert_eq!(validate_media_operation(&project, &valid).unwrap().len(), 2);
    let mixed = input(vec![
        project.assets[0].id.clone(),
        project.assets[2].id.clone(),
    ]);
    assert!(validate_media_operation(&project, &mixed)
        .unwrap_err()
        .contains("video"));
    let duplicate = input(vec![
        project.assets[0].id.clone(),
        project.assets[0].id.clone(),
    ]);
    assert!(validate_media_operation(&project, &duplicate)
        .unwrap_err()
        .contains("trùng"));
}

#[test]
fn collage_is_bounded_to_two_through_four_images() {
    let (_root, project) = project(&["image", "image", "image", "image", "image"]);
    let input = LibraryMediaOperationInput {
        project_id: project.id.clone(),
        expected_updated_at_ms: project.updated_at_ms,
        asset_ids: project
            .assets
            .iter()
            .map(|asset| asset.id.clone())
            .collect(),
        mode: "collage".into(),
        custom_name: Some("bảng ảnh".into()),
    };
    assert!(validate_media_operation(&project, &input)
        .unwrap_err()
        .contains("số file"));
}

#[test]
fn concat_manifest_normalizes_windows_extended_paths_for_ffmpeg_stdin() {
    let paths = vec![
        std::path::PathBuf::from(r"\\?\C:\Media\một.mp4"),
        std::path::PathBuf::from(r"\\?\UNC\server\share\hai.mp4"),
    ];
    assert_eq!(
        concat_manifest(&paths),
        "file 'C:/Media/một.mp4'\nfile '//server/share/hai.mp4'"
    );
}
