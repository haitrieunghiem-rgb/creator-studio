use crate::domain::{CreateProjectInput, ExportFormat, ExportRecord, MediaAsset};
use crate::video_trim::{
    output_file_name, validate_output_directory, validate_trim_input, VideoTrimInput,
};
use std::fs;
use tempfile::{tempdir, TempDir};
use uuid::Uuid;

fn project_with_video(record_as_export: bool) -> (TempDir, crate::domain::CreatorProject, String) {
    let dir = tempdir().expect("temp dir");
    let path = dir.path().join("nguồn.chuyển-động.mp4");
    fs::write(&path, b"not-empty-video-fixture").expect("video fixture");
    let canonical = path.canonicalize().expect("canonical video");
    let path_text = canonical.to_string_lossy().into_owned();
    let mut project = crate::domain::CreatorProject::new(CreateProjectInput {
        name: "Trim".to_owned(),
        brief: String::new(),
    })
    .expect("project");
    if record_as_export {
        project.export_records.push(ExportRecord {
            id: Uuid::new_v4().to_string(),
            path: path_text.clone(),
            format: ExportFormat::Mp4,
            generation_input_hash: project.current_input_hash.clone(),
            exported_at_ms: 1,
        });
    } else {
        project.assets.push(MediaAsset {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, path_text.as_bytes()).to_string(),
            path: path_text.clone(),
            name: "nguồn.chuyển-động.mp4".to_owned(),
            kind: "video".to_owned(),
            size_bytes: fs::metadata(&canonical).expect("metadata").len(),
        });
    }
    (dir, project, path_text)
}

fn input(project: &crate::domain::CreatorProject, source_path: String) -> VideoTrimInput {
    VideoTrimInput {
        project_id: project.id.clone(),
        expected_updated_at_ms: project.updated_at_ms,
        source_path,
        start_sec: 1.25,
        end_sec: 4.75,
        output_format: "source".to_owned(),
        custom_name: Some("đoạn hay".to_owned()),
        output_directory: None,
    }
}

#[test]
fn accepts_exact_source_or_export_video_but_rejects_untracked_path() {
    let (_source_dir, source_project, source_path) = project_with_video(false);
    validate_trim_input(
        &source_project,
        &input(&source_project, source_path.clone()),
    )
    .expect("catalog video");

    let (_export_dir, export_project, export_path) = project_with_video(true);
    validate_trim_input(&export_project, &input(&export_project, export_path))
        .expect("recorded export");

    let outside = source_path.replace("nguồn.chuyển-động.mp4", "khác.mp4");
    fs::write(&outside, b"outside").expect("outside fixture");
    let error = validate_trim_input(&source_project, &input(&source_project, outside))
        .expect_err("untracked video must fail");
    assert!(error.contains("không thuộc project"));
}

#[test]
fn rejects_invalid_revision_interval_and_non_video_catalog_item() {
    let (_root, mut project, source_path) = project_with_video(false);
    let mut request = input(&project, source_path);
    request.expected_updated_at_ms += 1;
    assert!(validate_trim_input(&project, &request)
        .expect_err("stale revision")
        .contains("revision"));

    request.expected_updated_at_ms = project.updated_at_ms;
    request.end_sec = request.start_sec;
    assert!(validate_trim_input(&project, &request)
        .expect_err("empty interval")
        .contains("Khoảng cắt"));

    project.assets[0].kind = "image".to_owned();
    request.end_sec = request.start_sec + 1.0;
    assert!(validate_trim_input(&project, &request)
        .expect_err("image source")
        .contains("không thuộc project"));
}

#[test]
fn output_name_keeps_real_extension_and_sanitizes_user_name() {
    let source = std::path::Path::new("C:/media/nguồn.chuyển-động.mp4");
    assert_eq!(
        output_file_name(source, "source", Some(" đoạn: hay? ")).expect("source name"),
        "đoạn_ hay__cut.mp4"
    );
    assert_eq!(
        output_file_name(source, "mp4", None).expect("mp4 name"),
        "nguồn.chuyển-động_cut.mp4"
    );
}

#[test]
fn output_directory_accepts_real_absolute_directory_and_rejects_file_or_relative_path() {
    let directory = tempdir().expect("output directory");
    assert_eq!(
        validate_output_directory(directory.path().to_string_lossy().as_ref())
            .expect("real directory"),
        directory.path()
    );

    let file = directory.path().join("not-a-directory");
    fs::write(&file, b"file").expect("file fixture");
    assert!(validate_output_directory(file.to_string_lossy().as_ref())
        .expect_err("file must fail")
        .contains("thư mục thật"));
    assert!(validate_output_directory("relative/output")
        .expect_err("relative path must fail")
        .contains("tuyệt đối"));
}
