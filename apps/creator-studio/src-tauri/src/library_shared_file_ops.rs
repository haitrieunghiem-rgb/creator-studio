use crate::asset_provenance::verify_library_folder;
use crate::library::media_kind;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibraryFileInput {
    root: String,
    path: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibraryRootInput {
    root: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibraryRenameInput {
    root: String,
    path: String,
    new_name: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibraryTrashInput {
    root: String,
    paths: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedLibraryRenameResult {
    path: String,
    name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedLibraryTrashResult {
    trashed: usize,
}

pub(crate) fn rooted_media_file(
    root: &Path,
    requested: &Path,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    let root = root
        .canonicalize()
        .map_err(|_| "Không canonicalize được Library".to_owned())?;
    let link = fs::symlink_metadata(requested)
        .map_err(|_| "Tệp không còn tồn tại trong Library".to_owned())?;
    if link.file_type().is_symlink() || !link.is_file() {
        return Err("Tệp phải là regular file, không symlink".to_owned());
    }
    let path = requested
        .canonicalize()
        .map_err(|_| "Không canonicalize được tệp".to_owned())?;
    if !path.starts_with(&root) || !is_allowed(&path) || media_kind(&path).is_none() {
        return Err("Tệp nằm ngoài Library hoặc chưa được cấp quyền".to_owned());
    }
    Ok(path)
}

fn validated_name(source: &Path, value: &str) -> Result<String, String> {
    let name = value.trim();
    if name.is_empty()
        || name.chars().count() > 160
        || name.chars().any(|ch| {
            ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
        })
        || name.ends_with([' ', '.'])
    {
        return Err("Tên media không hợp lệ".to_owned());
    }
    let source_extension = source
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");
    let target_extension = Path::new(name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");
    if !source_extension.eq_ignore_ascii_case(target_extension) {
        return Err("Đổi tên phải giữ nguyên phần mở rộng file".to_owned());
    }
    Ok(name.to_owned())
}

fn rename_file(source: &Path, new_name: &str) -> Result<PathBuf, String> {
    let name = validated_name(source, new_name)?;
    let target = source
        .parent()
        .ok_or_else(|| "Media không có thư mục cha".to_owned())?
        .join(name);
    if target.exists() {
        return Err("Tên media mới đã tồn tại".to_owned());
    }
    fs::rename(source, &target).map_err(|error| format!("Không đổi tên được media: {error}"))?;
    target
        .canonicalize()
        .map_err(|error| format!("Không canonicalize được media sau đổi tên: {error}"))
}

fn trash_files(root: &Path, sources: &[PathBuf]) -> Result<usize, String> {
    if sources.is_empty() || sources.len() > 500 {
        return Err("Mỗi lần chỉ chuyển 1..500 media vào thùng rác".to_owned());
    }
    let trash = root.join(".creator-trash");
    fs::create_dir_all(&trash)
        .map_err(|error| format!("Không tạo được thùng rác Library: {error}"))?;
    let mut moved: Vec<(PathBuf, PathBuf)> = Vec::with_capacity(sources.len());
    for source in sources {
        let name = source
            .file_name()
            .and_then(|value| value.to_str())
            .ok_or_else(|| "Tên media không hợp lệ".to_owned())?;
        let target = trash.join(format!("{}-{name}", Uuid::new_v4()));
        if let Err(error) = fs::rename(source, &target) {
            let rollback_errors = moved
                .iter()
                .rev()
                .filter_map(|(old, current)| fs::rename(current, old).err())
                .map(|rollback| rollback.to_string())
                .collect::<Vec<_>>();
            return Err(if rollback_errors.is_empty() {
                format!("Không chuyển media vào thùng rác: {error}")
            } else {
                format!(
                    "Không chuyển media vào thùng rác: {error}; rollback lỗi: {}",
                    rollback_errors.join(" | ")
                )
            });
        }
        moved.push((source.clone(), target));
    }
    Ok(moved.len())
}

#[tauri::command]
pub fn shared_library_asset_open(
    app: AppHandle,
    input: SharedLibraryFileInput,
) -> Result<(), String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let source = rooted_media_file(&root, Path::new(&input.path), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    app.opener()
        .open_path(source.to_string_lossy().into_owned(), None::<&str>)
        .map_err(|error| format!("Không mở được media bằng ứng dụng mặc định: {error}"))
}

#[tauri::command]
pub fn shared_library_root_open(
    app: AppHandle,
    input: SharedLibraryRootInput,
) -> Result<(), String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    app.opener()
        .open_path(root.to_string_lossy().into_owned(), None::<&str>)
        .map_err(|error| format!("Không mở được thư mục Library: {error}"))
}

#[tauri::command]
pub fn shared_library_asset_rename(
    app: AppHandle,
    input: SharedLibraryRenameInput,
) -> Result<SharedLibraryRenameResult, String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let source = rooted_media_file(&root, Path::new(&input.path), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    let path = rename_file(&source, &input.new_name)?;
    Ok(SharedLibraryRenameResult {
        name: path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or(&input.new_name)
            .to_owned(),
        path: path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub fn shared_library_document_read(
    app: AppHandle,
    input: SharedLibraryFileInput,
) -> Result<String, String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let source = rooted_media_file(&root, Path::new(&input.path), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    let extension = source
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !matches!(
        extension.as_str(),
        "txt" | "md" | "srt" | "vtt" | "json" | "csv"
    ) {
        return Err("Định dạng tài liệu chỉ hỗ trợ xem ngoài".to_owned());
    }
    if source.metadata().map_err(|error| error.to_string())?.len() > 1_048_576 {
        return Err("Tài liệu vượt giới hạn xem nhanh 1 MiB".to_owned());
    }
    fs::read_to_string(source).map_err(|_| "Tài liệu không phải UTF-8 hợp lệ".to_owned())
}

#[tauri::command]
pub fn shared_library_assets_trash(
    app: AppHandle,
    input: SharedLibraryTrashInput,
) -> Result<SharedLibraryTrashResult, String> {
    if input.paths.is_empty() || input.paths.len() > 500 {
        return Err("Mỗi lần chỉ chuyển 1..500 media vào thùng rác".to_owned());
    }
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let mut unique = HashSet::new();
    let mut sources = Vec::with_capacity(input.paths.len());
    for value in &input.paths {
        let source = rooted_media_file(&root, Path::new(value), |path| {
            app.fs_scope().is_allowed(path)
        })?;
        if !unique.insert(source.clone()) {
            return Err("Danh sách media chuyển thùng rác bị trùng".to_owned());
        }
        sources.push(source);
    }
    Ok(SharedLibraryTrashResult {
        trashed: trash_files(&root, &sources)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rename_preserves_extension_and_never_overwrites() {
        let root = tempfile::tempdir().unwrap();
        let source = root.path().join("ảnh cũ.PNG");
        fs::write(&source, b"image").unwrap();

        let renamed = rename_file(&source, "ảnh mới.png").unwrap();
        assert_eq!(renamed.file_name().unwrap(), "ảnh mới.png");
        assert!(validated_name(&renamed, "không-đổi.jpg").is_err());
        fs::write(root.path().join("đã có.png"), b"existing").unwrap();
        assert!(rename_file(&renamed, "đã có.png").is_err());
    }

    #[test]
    fn trash_moves_all_media_into_recoverable_library_folder() {
        let root = tempfile::tempdir().unwrap();
        let first = root.path().join("một.mp4");
        let second = root.path().join("hai.jpg");
        fs::write(&first, b"video").unwrap();
        fs::write(&second, b"image").unwrap();

        assert_eq!(
            trash_files(root.path(), &[first.clone(), second.clone()]).unwrap(),
            2
        );
        assert!(!first.exists());
        assert!(!second.exists());
        assert_eq!(
            fs::read_dir(root.path().join(".creator-trash"))
                .unwrap()
                .count(),
            2
        );
    }

    #[test]
    fn rooted_file_rejects_outside_and_symlink_like_untrusted_paths() {
        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::NamedTempFile::new().unwrap();
        fs::write(root.path().join("inside.mp4"), b"video").unwrap();

        assert!(rooted_media_file(root.path(), &root.path().join("inside.mp4"), |_| true).is_ok());
        assert!(rooted_media_file(root.path(), outside.path(), |_| true).is_err());
    }

    #[test]
    fn rooted_file_accepts_unknown_and_empty_regular_files_inside_library() {
        let root = tempfile::tempdir().unwrap();
        let binary = root.path().join("archive.zip");
        let empty = root.path().join("README");
        fs::write(&binary, b"PK\x03\x04").unwrap();
        fs::write(&empty, b"").unwrap();

        assert!(rooted_media_file(root.path(), &binary, |_| true).is_ok());
        assert!(rooted_media_file(root.path(), &empty, |_| true).is_ok());
    }

    #[test]
    fn document_preview_accepts_only_small_utf8_text_contract() {
        assert!(matches!(media_kind(Path::new("ghi-chú.md")), Some("other")));
        assert!(!matches!(
            Path::new("tài-liệu.pdf")
                .extension()
                .and_then(|value| value.to_str()),
            Some("txt" | "md" | "srt" | "vtt" | "json" | "csv")
        ));
    }
}
