use crate::asset_provenance::verify_library_folder;
use crate::library::media_kind;
use crate::library_shared_file_ops::rooted_media_file;
use crate::video_trim::{execute_video_trim, validate_output_directory, VideoTrimResult};
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibraryVideoTrimInput {
    root: String,
    source_path: String,
    start_sec: f64,
    end_sec: f64,
    output_format: String,
    custom_name: Option<String>,
    output_directory: Option<String>,
}

fn validate_shared_video(
    root: &Path,
    source: &Path,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    let source = rooted_media_file(root, source, is_allowed)?;
    if media_kind(&source) != Some("video") {
        return Err("File đã chọn không phải video Library".to_owned());
    }
    Ok(source)
}

fn default_output_directory(root: &Path) -> Result<PathBuf, String> {
    let directory = root.join("Edited");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Không tạo được thư mục Edited: {error}"))?;
    Ok(directory)
}

#[tauri::command]
pub async fn shared_library_video_trim(
    app: AppHandle,
    input: SharedLibraryVideoTrimInput,
) -> Result<VideoTrimResult, String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let source = validate_shared_video(&root, Path::new(&input.source_path), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    let output_dir = if let Some(directory) = input
        .output_directory
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        validate_output_directory(directory)?
    } else {
        default_output_directory(&root)?
    };
    execute_video_trim(
        &app,
        &source,
        input.start_sec,
        input.end_sec,
        &input.output_format,
        input.custom_name.as_deref(),
        &output_dir,
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_video_inside_active_library_root() {
        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let video = root.path().join("clip.MOV");
        let image = root.path().join("ảnh.png");
        let external = outside.path().join("ngoài.mp4");
        fs::write(&video, b"video").unwrap();
        fs::write(&image, b"image").unwrap();
        fs::write(&external, b"video").unwrap();

        assert!(validate_shared_video(root.path(), &video, |_| true).is_ok());
        assert!(validate_shared_video(root.path(), &image, |_| true).is_err());
        assert!(validate_shared_video(root.path(), &external, |_| true).is_err());
        assert!(validate_shared_video(root.path(), &video, |_| false).is_err());
    }

    #[test]
    fn default_output_is_recoverable_edited_folder() {
        let root = tempfile::tempdir().unwrap();
        let output = default_output_directory(root.path()).unwrap();
        assert_eq!(output, root.path().join("Edited"));
        assert!(output.is_dir());
    }
}
