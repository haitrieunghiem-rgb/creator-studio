use crate::commands::app_root;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_fs::FsExt;

const CONFIG_FILE: &str = "resource-library.json";
pub(crate) const FONT_EXTENSIONS: [&str; 4] = ["ttf", "otf", "woff", "woff2"];

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ResourceLibrarySetRootInput {
    pub root: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ResourceLibraryConfig {
    root: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceLibraryFolders {
    pub fonts: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceLibraryCounts {
    pub fonts: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceLibraryStatus {
    pub root: Option<String>,
    pub folders: Option<ResourceLibraryFolders>,
    pub counts: ResourceLibraryCounts,
}

fn validate_root(path: &Path) -> Result<PathBuf, String> {
    if !path.is_absolute() {
        return Err("Kho tài nguyên phải là đường dẫn tuyệt đối".to_owned());
    }
    let metadata = fs::symlink_metadata(path)
        .map_err(|error| format!("Không đọc được kho tài nguyên {}: {error}", path.display()))?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err("Kho tài nguyên phải là thư mục thật, không phải file hoặc symlink".to_owned());
    }
    path.canonicalize()
        .map_err(|error| format!("Không canonicalize được kho tài nguyên: {error}"))
}

fn folders(root: &Path) -> ResourceLibraryFolders {
    ResourceLibraryFolders {
        fonts: root.join("Fonts").to_string_lossy().into_owned(),
    }
}

pub(crate) fn ensure_structure(root: &Path) -> Result<ResourceLibraryFolders, String> {
    let expected = folders(root);
    for directory in [&expected.fonts] {
        fs::create_dir_all(directory)
            .map_err(|error| format!("Không tạo được folder tài nguyên {directory}: {error}"))?;
        let canonical = Path::new(directory).canonicalize().map_err(|error| {
            format!("Không kiểm tra được folder tài nguyên {directory}: {error}")
        })?;
        if !canonical.starts_with(root) {
            return Err("Folder tài nguyên thoát khỏi root đã chọn".to_owned());
        }
    }
    Ok(expected)
}

fn config_path(app_data_root: &Path) -> PathBuf {
    app_data_root.join(CONFIG_FILE)
}

fn save_config(app_data_root: &Path, root: &Path) -> Result<(), String> {
    fs::create_dir_all(app_data_root)
        .map_err(|error| format!("Không tạo được app-data Creator: {error}"))?;
    let bytes = serde_json::to_vec_pretty(&ResourceLibraryConfig {
        root: root.to_string_lossy().into_owned(),
    })
    .map_err(|error| format!("Không serialize được cấu hình tài nguyên: {error}"))?;
    fs::write(config_path(app_data_root), bytes)
        .map_err(|error| format!("Không lưu được cấu hình tài nguyên: {error}"))
}

fn load_config(app_data_root: &Path) -> Result<Option<ResourceLibraryConfig>, String> {
    match fs::read(config_path(app_data_root)) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map(Some)
            .map_err(|error| format!("Cấu hình kho tài nguyên không hợp lệ: {error}")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("Không đọc được cấu hình kho tài nguyên: {error}")),
    }
}

fn count_files(directory: &str, extensions: &[&str]) -> usize {
    fs::read_dir(directory)
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .filter(|entry| {
            entry
                .file_type()
                .is_ok_and(|kind| kind.is_file() && !kind.is_symlink())
                && entry
                    .path()
                    .extension()
                    .and_then(|ext| ext.to_str())
                    .is_some_and(|ext| {
                        extensions
                            .iter()
                            .any(|allowed| ext.eq_ignore_ascii_case(allowed))
                    })
        })
        .count()
}

fn status_for_root(root: &Path) -> Result<ResourceLibraryStatus, String> {
    let expected = ensure_structure(root)?;
    Ok(ResourceLibraryStatus {
        root: Some(root.to_string_lossy().into_owned()),
        counts: ResourceLibraryCounts {
            fonts: count_files(&expected.fonts, &FONT_EXTENSIONS),
        },
        folders: Some(expected),
    })
}

pub(crate) fn configured_root(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    let Some(config) = load_config(&app_root(app)?)? else {
        return Ok(None);
    };
    let root = validate_root(Path::new(&config.root))?;
    if !app.fs_scope().is_allowed(&root) {
        return Err("Kho tài nguyên cần được chọn lại qua hộp thoại Creator Studio".to_owned());
    }
    app.asset_protocol_scope()
        .allow_directory(&root, true)
        .map_err(|error| format!("Không cấp được quyền đọc kho tài nguyên: {error}"))?;
    Ok(Some(root))
}

#[tauri::command]
pub fn resource_library_status(app: AppHandle) -> Result<ResourceLibraryStatus, String> {
    match configured_root(&app)? {
        Some(root) => status_for_root(&root),
        None => Ok(ResourceLibraryStatus {
            root: None,
            folders: None,
            counts: ResourceLibraryCounts::default(),
        }),
    }
}

#[tauri::command]
pub fn resource_library_set_root(
    app: AppHandle,
    input: ResourceLibrarySetRootInput,
) -> Result<ResourceLibraryStatus, String> {
    let root = validate_root(Path::new(input.root.trim()))?;
    if !app.fs_scope().is_allowed(&root) {
        return Err("Kho tài nguyên chưa được chọn qua hộp thoại Creator Studio".to_owned());
    }
    app.asset_protocol_scope()
        .allow_directory(&root, true)
        .map_err(|error| format!("Không cấp được quyền đọc kho tài nguyên: {error}"))?;
    let status = status_for_root(&root)?;
    save_config(&app_root(&app)?, &root)?;
    Ok(status)
}

#[cfg(test)]
#[path = "resource_library_tests.rs"]
mod tests;
