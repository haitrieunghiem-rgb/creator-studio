use crate::commands::project_store;
use crate::domain::CreatorProject;
use crate::store::{ProjectStore, StoreError};
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibraryRenameInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub asset_id: String,
    pub new_name: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibrarySoftDeleteInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub asset_id: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibraryDocumentReadInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub asset_id: String,
}

fn conflict(project: &CreatorProject, expected: u64) -> String {
    StoreError::Conflict {
        project_id: project.id.clone(),
        expected,
        actual: project.updated_at_ms,
    }
    .to_string()
}

pub(crate) fn regular_catalog_file(
    project: &CreatorProject,
    asset_id: &str,
) -> Result<(usize, PathBuf), String> {
    let index = project
        .assets
        .iter()
        .position(|asset| asset.id == asset_id)
        .ok_or_else(|| "Media không còn trong Creator catalog".to_owned())?;
    let requested = PathBuf::from(&project.assets[index].path);
    let metadata = fs::symlink_metadata(&requested)
        .map_err(|_| "Không đọc được media trong catalog".to_owned())?;
    if metadata.file_type().is_symlink() || !metadata.is_file() || metadata.len() == 0 {
        return Err("Media phải là regular file không rỗng, không symlink".to_owned());
    }
    let canonical = requested
        .canonicalize()
        .map_err(|_| "Không canonicalize được media".to_owned())?;
    Ok((index, canonical))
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
    let old_extension = source
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");
    let new_extension = Path::new(name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");
    if !old_extension.eq_ignore_ascii_case(new_extension) {
        return Err("Đổi tên phải giữ nguyên phần mở rộng file".to_owned());
    }
    Ok(name.to_owned())
}

fn save_after_move(
    store: &ProjectStore,
    mut project: CreatorProject,
    expected_updated_at_ms: u64,
    source: &Path,
    target: &Path,
) -> Result<CreatorProject, String> {
    project.stamp_current_input_hash()?;
    project.validate()?;
    match store.save_if_revision(project, expected_updated_at_ms) {
        Ok(saved) => Ok(saved),
        Err(error) => {
            let rollback = fs::rename(target, source);
            match rollback {
                Ok(()) => Err(error.to_string()),
                Err(rollback_error) => Err(format!(
                    "{}; không rollback được file: {rollback_error}",
                    error
                )),
            }
        }
    }
}

pub(crate) fn rename_library_asset(
    store: &ProjectStore,
    input: LibraryRenameInput,
) -> Result<CreatorProject, String> {
    let mut project = store
        .load(&input.project_id)
        .map_err(|error| error.to_string())?;
    if project.updated_at_ms != input.expected_updated_at_ms {
        return Err(conflict(&project, input.expected_updated_at_ms));
    }
    let (index, source) = regular_catalog_file(&project, &input.asset_id)?;
    let name = validated_name(&source, &input.new_name)?;
    let target = source
        .parent()
        .ok_or_else(|| "Media không có thư mục cha".to_owned())?
        .join(&name);
    if target.exists() {
        return Err("Tên media mới đã tồn tại".to_owned());
    }
    fs::rename(&source, &target).map_err(|error| format!("Không đổi tên được media: {error}"))?;
    let canonical_target = target.canonicalize().map_err(|error| {
        let _ = fs::rename(&target, &source);
        format!("Không canonicalize được media sau đổi tên: {error}")
    })?;
    let old_path = project.assets[index].path.clone();
    project.assets[index].name = name;
    project.assets[index].path = canonical_target.to_string_lossy().into_owned();
    for favorite in &mut project.library.favorite_paths {
        if *favorite == old_path {
            *favorite = project.assets[index].path.clone();
        }
    }
    save_after_move(
        store,
        project,
        input.expected_updated_at_ms,
        &source,
        &canonical_target,
    )
}

pub(crate) fn soft_delete_library_asset(
    store: &ProjectStore,
    input: LibrarySoftDeleteInput,
) -> Result<CreatorProject, String> {
    let mut project = store
        .load(&input.project_id)
        .map_err(|error| error.to_string())?;
    if project.updated_at_ms != input.expected_updated_at_ms {
        return Err(conflict(&project, input.expected_updated_at_ms));
    }
    let (index, source) = regular_catalog_file(&project, &input.asset_id)?;
    let library_root = project
        .library_folder
        .as_deref()
        .ok_or_else(|| "Project chưa có Library".to_owned())?;
    let root = Path::new(library_root)
        .canonicalize()
        .map_err(|_| "Library root không hợp lệ".to_owned())?;
    if !source.starts_with(&root) {
        return Err("Media nằm ngoài Library project".to_owned());
    }
    let trash = root.join(".creator-trash");
    fs::create_dir_all(&trash)
        .map_err(|error| format!("Không tạo được thùng rác Library: {error}"))?;
    let name = source
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or_else(|| "Tên media không hợp lệ".to_owned())?;
    let target = trash.join(format!("{}-{name}", Uuid::new_v4()));
    fs::rename(&source, &target)
        .map_err(|error| format!("Không chuyển media vào thùng rác: {error}"))?;
    let removed_path = project.assets[index].path.clone();
    project.assets.remove(index);
    project
        .library
        .favorite_paths
        .retain(|path| path != &removed_path);
    save_after_move(
        store,
        project,
        input.expected_updated_at_ms,
        &source,
        &target,
    )
}

pub(crate) fn read_library_document(
    store: &ProjectStore,
    input: LibraryDocumentReadInput,
) -> Result<String, String> {
    let project = store
        .load(&input.project_id)
        .map_err(|error| error.to_string())?;
    if project.updated_at_ms != input.expected_updated_at_ms {
        return Err(conflict(&project, input.expected_updated_at_ms));
    }
    let (index, path) = regular_catalog_file(&project, &input.asset_id)?;
    if project.assets[index].kind != "other" {
        return Err("Media không phải tài liệu đọc được".to_owned());
    }
    let extension = path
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
    let metadata = path
        .metadata()
        .map_err(|_| "Không đọc được metadata tài liệu".to_owned())?;
    if metadata.len() > 1_048_576 {
        return Err("Tài liệu vượt giới hạn xem nhanh 1 MiB".to_owned());
    }
    fs::read_to_string(path).map_err(|_| "Tài liệu không phải UTF-8 hợp lệ".to_owned())
}

#[tauri::command]
pub fn library_asset_rename(
    app: AppHandle,
    input: LibraryRenameInput,
) -> Result<CreatorProject, String> {
    rename_library_asset(&project_store(&app)?, input)
}

#[tauri::command]
pub fn library_asset_soft_delete(
    app: AppHandle,
    input: LibrarySoftDeleteInput,
) -> Result<CreatorProject, String> {
    soft_delete_library_asset(&project_store(&app)?, input)
}

#[tauri::command]
pub fn library_document_read(
    app: AppHandle,
    input: LibraryDocumentReadInput,
) -> Result<String, String> {
    read_library_document(&project_store(&app)?, input)
}
