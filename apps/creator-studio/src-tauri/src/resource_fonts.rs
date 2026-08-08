use crate::resource_library::{configured_root, ensure_structure, FONT_EXTENSIONS};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ResourceFontImportInput {
    pub paths: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceFontEntry {
    pub id: String,
    pub family: String,
    pub file_path: String,
    pub format: String,
    pub size_bytes: u64,
    pub mtime_ms: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceFontListResult {
    pub success: bool,
    pub entries: Vec<ResourceFontEntry>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceFontImportResult {
    pub success: bool,
    pub added: Vec<ResourceFontEntry>,
    pub errors: Vec<String>,
}

fn font_entries(root: &Path) -> Result<Vec<ResourceFontEntry>, String> {
    let mut entries = Vec::new();
    for entry in fs::read_dir(root.join("Fonts"))
        .map_err(|error| format!("Không đọc được folder Fonts: {error}"))?
    {
        let entry = entry.map_err(|error| format!("Không đọc được font: {error}"))?;
        let kind = entry
            .file_type()
            .map_err(|error| format!("Không stat được font: {error}"))?;
        if !kind.is_file() || kind.is_symlink() {
            continue;
        }
        let path = entry.path();
        let extension = path
            .extension()
            .and_then(|ext| ext.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !FONT_EXTENSIONS.contains(&extension.as_str()) {
            continue;
        }
        let metadata = entry
            .metadata()
            .map_err(|error| format!("Không đọc được metadata font: {error}"))?;
        let base = path
            .file_stem()
            .and_then(|name| name.to_str())
            .unwrap_or("Font");
        let family_raw = base.split_once("__").map_or(base, |(_, family)| family);
        let family = family_raw
            .replace(['-', '_'], " ")
            .split_whitespace()
            .map(|part| {
                let mut chars = part.chars();
                chars.next().map_or_else(String::new, |first| {
                    first.to_uppercase().collect::<String>() + chars.as_str()
                })
            })
            .collect::<Vec<_>>()
            .join(" ");
        entries.push(ResourceFontEntry {
            id: base.to_owned(),
            family: if family.is_empty() {
                base.to_owned()
            } else {
                family
            },
            file_path: path.to_string_lossy().into_owned(),
            format: match extension.as_str() {
                "ttf" => "truetype",
                "otf" => "opentype",
                other => other,
            }
            .to_owned(),
            size_bytes: metadata.len(),
            mtime_ms: metadata
                .modified()
                .ok()
                .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
                .map_or(0, |duration| duration.as_millis() as u64),
        });
    }
    entries.sort_by(|left, right| {
        right
            .mtime_ms
            .cmp(&left.mtime_ms)
            .then_with(|| left.id.cmp(&right.id))
    });
    Ok(entries)
}

#[tauri::command]
pub fn resource_font_list(app: AppHandle) -> Result<ResourceFontListResult, String> {
    let root =
        configured_root(&app)?.ok_or_else(|| "Chưa chọn kho tài nguyên dùng chung".to_owned())?;
    ensure_structure(&root)?;
    Ok(ResourceFontListResult {
        success: true,
        entries: font_entries(&root)?,
    })
}

#[tauri::command]
pub fn resource_font_import(
    app: AppHandle,
    input: ResourceFontImportInput,
) -> Result<ResourceFontImportResult, String> {
    if input.paths.is_empty() || input.paths.len() > 20 {
        return Err("Mỗi lần chỉ nhập 1..20 font".to_owned());
    }
    let root =
        configured_root(&app)?.ok_or_else(|| "Chưa chọn kho tài nguyên dùng chung".to_owned())?;
    let font_dir = root.join("Fonts");
    ensure_structure(&root)?;
    let mut added_paths = Vec::new();
    let mut errors = Vec::new();
    for raw in input.paths {
        let source = PathBuf::from(raw.trim());
        let result = import_one(&app, &font_dir, &source);
        match result {
            Ok(path) => added_paths.push(path),
            Err(error) => errors.push(format!("{}: {error}", source.display())),
        }
    }
    let entries = font_entries(&root)?;
    let added = entries
        .into_iter()
        .filter(|entry| {
            added_paths
                .iter()
                .any(|path| entry.file_path == path.to_string_lossy())
        })
        .collect();
    Ok(ResourceFontImportResult {
        success: true,
        added,
        errors,
    })
}

fn import_one(app: &AppHandle, font_dir: &Path, source: &Path) -> Result<PathBuf, String> {
    if !source.is_absolute() || !app.fs_scope().is_allowed(source) {
        return Err("font chưa được chọn qua hộp thoại Creator Studio".to_owned());
    }
    let link = fs::symlink_metadata(source).map_err(|error| error.to_string())?;
    if link.file_type().is_symlink() || !link.is_file() {
        return Err("font phải là file thường".to_owned());
    }
    let canonical = source.canonicalize().map_err(|error| error.to_string())?;
    let extension = canonical
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !FONT_EXTENSIONS.contains(&extension.as_str()) {
        return Err("đuôi font không hỗ trợ".to_owned());
    }
    if canonical.parent() == Some(font_dir) {
        return Ok(canonical);
    }
    let name = canonical
        .file_name()
        .ok_or_else(|| "font thiếu tên file".to_owned())?;
    let stem = canonical
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("font");
    let mut target = font_dir.join(name);
    for index in 1..=1_000 {
        if !target.exists() {
            break;
        }
        target = font_dir.join(format!("{stem}-{index}.{extension}"));
    }
    if target.exists() {
        return Err("không tạo được tên font không trùng".to_owned());
    }
    fs::copy(&canonical, &target).map_err(|error| error.to_string())?;
    Ok(target)
}

#[cfg(test)]
#[path = "resource_fonts_tests.rs"]
mod tests;
