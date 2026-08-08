use crate::asset_provenance::verify_library_folder;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Component, Path};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;
use uuid::Uuid;
use walkdir::WalkDir;

const COPY_BUFFER_BYTES: usize = 64 * 1024;
const MANIFEST_NAME: &str = ".creator-snapshot-manifest.json";
#[cfg(windows)]
const FILE_SHARE_READ: u32 = 0x0000_0001;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SharedLibrarySnapshotInput {
    source_root: String,
    target_root: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedLibrarySnapshotResult {
    snapshot_path: String,
    file_count: u64,
    total_bytes: u64,
    manifest_path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SnapshotManifest {
    schema_version: u32,
    status: &'static str,
    source_root: String,
    created_at_ms: u64,
    file_count: u64,
    total_bytes: u64,
    files: Vec<SnapshotFile>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SnapshotFile {
    relative_path: String,
    size_bytes: u64,
    modified_at_ms: u64,
    sha256: String,
}

#[tauri::command]
pub async fn shared_library_snapshot(
    app: AppHandle,
    input: SharedLibrarySnapshotInput,
) -> Result<SharedLibrarySnapshotResult, String> {
    let source =
        verify_library_folder(&app, &input.source_root).map_err(|error| error.to_string())?;
    let target =
        verify_library_folder(&app, &input.target_root).map_err(|error| error.to_string())?;
    validate_snapshot_roots(&source, &target)?;
    tauri::async_runtime::spawn_blocking(move || create_snapshot(&source, &target))
        .await
        .map_err(|_| "Luồng sao lưu Library bị gián đoạn".to_owned())?
}

pub(crate) fn validate_snapshot_roots(source: &Path, target: &Path) -> Result<(), String> {
    if source.starts_with(target) || target.starts_with(source) {
        return Err(
            "Thư mục nguồn và đích sao lưu không được trùng hoặc nằm trong nhau".to_owned(),
        );
    }
    Ok(())
}

pub(crate) fn create_snapshot(
    source: &Path,
    target: &Path,
) -> Result<SharedLibrarySnapshotResult, String> {
    validate_snapshot_roots(source, target)?;
    ensure_directory(source, "Library nguồn")?;
    ensure_directory(target, "thư mục sao lưu")?;
    let created_at_ms = time_ms(SystemTime::now(), "thời điểm tạo snapshot")?;
    let id = Uuid::new_v4();
    let staging = target.join(format!(".creator-snapshot-{id}.partial"));
    let published = target.join(format!("Creator-Library-snapshot-{created_at_ms}-{id}"));
    if published.exists() {
        return Err(format!(
            "Snapshot đích đã tồn tại, không ghi đè: {}",
            published.display()
        ));
    }
    fs::create_dir(&staging)
        .map_err(|error| path_error("Không tạo được staging", &staging, error))?;

    let outcome = (|| {
        let mut manifest = copy_tree(source, &staging, created_at_ms)?;
        manifest
            .files
            .sort_by(|left, right| left.relative_path.cmp(&right.relative_path));
        let manifest_staging = staging.join(MANIFEST_NAME);
        write_manifest(&manifest_staging, &manifest)?;
        fs::rename(&staging, &published)
            .map_err(|error| path_error("Không publish được snapshot", &published, error))?;
        Ok(SharedLibrarySnapshotResult {
            snapshot_path: published.to_string_lossy().into_owned(),
            file_count: manifest.file_count,
            total_bytes: manifest.total_bytes,
            manifest_path: published.join(MANIFEST_NAME).to_string_lossy().into_owned(),
        })
    })();
    outcome.map_err(|error: String| {
        format!(
            "{error}; bản sao dở dang được giữ tại {} để khôi phục",
            staging.display()
        )
    })
}

fn copy_tree(
    source: &Path,
    staging: &Path,
    created_at_ms: u64,
) -> Result<SnapshotManifest, String> {
    let mut files = Vec::new();
    let mut total_bytes = 0_u64;
    for item in WalkDir::new(source)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| entry.file_name() != ".creator-trash")
    {
        let entry = item.map_err(|error| format!("Không đọc được cây Library: {error}"))?;
        if entry.depth() == 0 {
            continue;
        }
        let relative = entry
            .path()
            .strip_prefix(source)
            .map_err(|_| "Không xác định được đường dẫn tương đối trong Library".to_owned())?;
        let destination = staging.join(relative);
        let kind = entry.file_type();
        if kind.is_symlink() {
            return Err(format!("Không sao lưu symlink: {}", entry.path().display()));
        }
        if kind.is_dir() {
            fs::create_dir(&destination)
                .map_err(|error| path_error("Không tạo được thư mục", &destination, error))?;
            continue;
        }
        if !kind.is_file() {
            return Err(format!(
                "Không sao lưu file đặc biệt: {}",
                entry.path().display()
            ));
        }
        let relative_path = portable_relative(relative)?;
        if relative_path == MANIFEST_NAME {
            return Err(format!("Library chứa tên file dành riêng {MANIFEST_NAME}"));
        }
        let record = copy_file(source, entry.path(), &destination, relative_path)?;
        total_bytes = total_bytes
            .checked_add(record.size_bytes)
            .ok_or_else(|| "Tổng dung lượng snapshot vượt giới hạn".to_owned())?;
        files.push(record);
    }
    Ok(SnapshotManifest {
        schema_version: 1,
        status: "complete",
        source_root: source.to_string_lossy().into_owned(),
        created_at_ms,
        file_count: files.len() as u64,
        total_bytes,
        files,
    })
}

fn copy_file(
    root: &Path,
    source_path: &Path,
    destination: &Path,
    relative_path: String,
) -> Result<SnapshotFile, String> {
    let before_link = fs::symlink_metadata(source_path)
        .map_err(|error| path_error("Không đọc được", source_path, error))?;
    if before_link.file_type().is_symlink() || !before_link.is_file() {
        return Err(format!(
            "Nguồn không phải regular file: {}",
            source_path.display()
        ));
    }
    let canonical = source_path
        .canonicalize()
        .map_err(|error| path_error("Không canonicalize được", source_path, error))?;
    if !canonical.starts_with(root) {
        return Err(format!("File nằm ngoài Library: {}", source_path.display()));
    }
    let before = canonical
        .metadata()
        .map_err(|error| path_error("Không đọc được metadata", &canonical, error))?;
    let modified_at_ms = metadata_time_ms(&before, &canonical)?;
    let mut source_file = open_source(&canonical)?;
    let opened_before = source_file.metadata().map_err(|error| error.to_string())?;
    if !same_state(&before, &opened_before)? {
        return Err("File đổi trước khi bắt đầu sao lưu".to_owned());
    }
    let mut destination_file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(destination)
        .map_err(|error| path_error("Không tạo được", destination, error))?;
    let mut digest = Sha256::new();
    let mut copied = 0_u64;
    let mut buffer = [0_u8; COPY_BUFFER_BYTES];
    loop {
        let read = source_file
            .read(&mut buffer)
            .map_err(|error| path_error("Không đọc được", &canonical, error))?;
        if read == 0 {
            break;
        }
        destination_file
            .write_all(&buffer[..read])
            .map_err(|error| path_error("Không ghi được", destination, error))?;
        digest.update(&buffer[..read]);
        copied += read as u64;
    }
    destination_file
        .sync_all()
        .map_err(|error| path_error("Không sync được", destination, error))?;
    let destination_len = destination_file
        .metadata()
        .map_err(|error| path_error("Không kiểm tra được", destination, error))?
        .len();
    let after_link = fs::symlink_metadata(source_path)
        .map_err(|error| path_error("Không đọc lại được", source_path, error))?;
    let after_canonical = source_path
        .canonicalize()
        .map_err(|error| path_error("Không canonicalize lại được", source_path, error))?;
    let after = after_canonical
        .metadata()
        .map_err(|error| path_error("Không đọc lại metadata", source_path, error))?;
    let opened_after = source_file.metadata().map_err(|error| error.to_string())?;
    if after_link.file_type().is_symlink()
        || after_canonical != canonical
        || !same_state(&before, &after)?
        || !same_state(&before, &opened_after)?
        || copied != before.len()
        || destination_len != copied
    {
        return Err(format!(
            "File đổi trong lúc sao lưu: {}",
            source_path.display()
        ));
    }
    Ok(SnapshotFile {
        relative_path,
        size_bytes: copied,
        modified_at_ms,
        sha256: hex::encode(digest.finalize()),
    })
}

fn ensure_directory(path: &Path, label: &str) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path)
        .map_err(|error| format!("Không kiểm tra được {label}: {error}"))?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err(format!("{label} không phải thư mục thường"));
    }
    Ok(())
}

fn open_source(path: &Path) -> Result<File, String> {
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.share_mode(FILE_SHARE_READ);
    }
    options
        .open(path)
        .map_err(|error| path_error("Không mở được", path, error))
}

fn same_state(expected: &fs::Metadata, actual: &fs::Metadata) -> Result<bool, String> {
    Ok(actual.is_file()
        && actual.len() == expected.len()
        && actual
            .modified()
            .map_err(|error| format!("Không đọc được modified time: {error}"))?
            == expected
                .modified()
                .map_err(|error| format!("Không đọc được modified time gốc: {error}"))?)
}

fn metadata_time_ms(metadata: &fs::Metadata, path: &Path) -> Result<u64, String> {
    let modified = metadata
        .modified()
        .map_err(|error| format!("Không đọc được modified time {}: {error}", path.display()))?;
    time_ms(modified, "modified time")
}

fn time_ms(value: SystemTime, label: &str) -> Result<u64, String> {
    let millis = value
        .duration_since(UNIX_EPOCH)
        .map_err(|_| format!("{label} nằm trước Unix epoch"))?
        .as_millis();
    u64::try_from(millis).map_err(|_| format!("{label} vượt giới hạn"))
}

fn portable_relative(path: &Path) -> Result<String, String> {
    path.components()
        .map(|component| match component {
            Component::Normal(value) => value
                .to_str()
                .map(str::to_owned)
                .ok_or_else(|| "Tên file không phải Unicode hợp lệ".to_owned()),
            _ => Err("Đường dẫn tương đối không hợp lệ".to_owned()),
        })
        .collect::<Result<Vec<_>, _>>()
        .map(|parts| parts.join("/"))
}

fn write_manifest(path: &Path, manifest: &SnapshotManifest) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(manifest)
        .map_err(|error| format!("Không serialize được manifest: {error}"))?;
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|error| path_error("Không tạo được manifest", path, error))?;
    file.write_all(&bytes)
        .map_err(|error| path_error("Không ghi được manifest", path, error))?;
    file.sync_all()
        .map_err(|error| path_error("Không sync được manifest", path, error))
}

fn path_error(action: &str, path: &Path, error: impl std::fmt::Display) -> String {
    format!("{action} {}: {error}", path.display())
}

#[cfg(test)]
#[path = "library_snapshot_tests.rs"]
mod tests;
