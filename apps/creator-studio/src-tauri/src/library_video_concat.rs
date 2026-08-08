use crate::asset_provenance::verify_library_folder;
use crate::library::media_kind;
use crate::library_media_ops::{
    concat_videos, next_output_path, safe_stem, LibraryMediaOperationResult,
};
use crate::library_shared_file_ops::rooted_media_file;
use serde::Deserialize;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibraryVideoConcatInput {
    root: String,
    source_paths: Vec<String>,
}

fn validate_shared_concat(
    root: &Path,
    source_paths: &[String],
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<Vec<PathBuf>, String> {
    if source_paths.len() < 2 || source_paths.len() > 20 {
        return Err("Mỗi lần chỉ ghép 2..20 video".to_owned());
    }
    let mut unique = HashSet::new();
    let mut paths = Vec::with_capacity(source_paths.len());
    for value in source_paths {
        let path = rooted_media_file(root, Path::new(value), &is_allowed)?;
        if media_kind(&path) != Some("video") {
            return Err("Ghép video chỉ nhận file video trong Library".to_owned());
        }
        if !unique.insert(path.clone()) {
            return Err("Danh sách video ghép bị trùng".to_owned());
        }
        paths.push(path);
    }
    Ok(paths)
}

fn output_stem(paths: &[PathBuf]) -> Result<String, String> {
    let first = paths[0]
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("video");
    safe_stem(None, &format!("{first}_merged_{}", paths.len()))
}

#[tauri::command]
pub async fn shared_library_video_concat(
    app: AppHandle,
    input: SharedLibraryVideoConcatInput,
) -> Result<LibraryMediaOperationResult, String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let paths = validate_shared_concat(&root, &input.source_paths, |path| {
        app.fs_scope().is_allowed(path)
    })?;
    let output_dir = root.join("Edited");
    fs::create_dir_all(&output_dir)
        .map_err(|error| format!("Không tạo được thư mục Edited: {error}"))?;
    let output = next_output_path(&output_dir, &output_stem(&paths)?);
    concat_videos(&app, &paths, &output).await?;
    let metadata = fs::symlink_metadata(&output)
        .map_err(|error| format!("Không kiểm tra được video đã ghép: {error}"))?;
    if metadata.file_type().is_symlink() || !metadata.is_file() || metadata.len() == 0 {
        return Err("FFmpeg không tạo được video ghép hợp lệ".to_owned());
    }
    Ok(LibraryMediaOperationResult {
        output_path: output.to_string_lossy().into_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_ordered_unique_library_videos_only() {
        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let first = root.path().join("một.mp4");
        let second = root.path().join("hai.MOV");
        let image = root.path().join("ảnh.png");
        let external = outside.path().join("ngoài.mp4");
        for path in [&first, &second, &image, &external] {
            fs::write(path, b"fixture").unwrap();
        }
        let valid = vec![
            first.to_string_lossy().into_owned(),
            second.to_string_lossy().into_owned(),
        ];
        let paths = validate_shared_concat(root.path(), &valid, |_| true).unwrap();
        assert_eq!(
            paths,
            vec![
                first.canonicalize().unwrap(),
                second.canonicalize().unwrap()
            ]
        );
        assert_eq!(output_stem(&paths).unwrap(), "một_merged_2");
        assert!(
            validate_shared_concat(root.path(), &[valid[0].clone(), valid[0].clone()], |_| true)
                .unwrap_err()
                .contains("trùng")
        );
        assert!(validate_shared_concat(
            root.path(),
            &[valid[0].clone(), image.to_string_lossy().into_owned()],
            |_| true
        )
        .unwrap_err()
        .contains("video"));
        assert!(validate_shared_concat(
            root.path(),
            &[valid[0].clone(), external.to_string_lossy().into_owned()],
            |_| true
        )
        .is_err());
    }
}
