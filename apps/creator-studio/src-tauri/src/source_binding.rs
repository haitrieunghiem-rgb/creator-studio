use crate::domain::{
    CreatorProject, DirectorPlan, DirectorPlanStatus, DirectorSourceBinding, MediaAsset,
};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File, Metadata};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const HASH_BUFFER_BYTES: usize = 64 * 1024;
const REBUILD_HINT: &str = "Hãy Quét lại Library và Tự dựng lại.";

struct FileSnapshot {
    canonical_path: PathBuf,
    size_bytes: u64,
    modified_at_ms: u64,
    sha256: String,
}

pub fn bind_ready_plan_sources(
    project: &CreatorProject,
    plan: &DirectorPlan,
) -> Result<Vec<DirectorSourceBinding>, String> {
    ensure_current_ready_plan(project, plan)?;
    let referenced = referenced_asset_ids(plan);
    bind_referenced_sources(project, &referenced)
}

pub fn bind_project_asset_sources(
    project: &CreatorProject,
    used_asset_ids: &[String],
) -> Result<Vec<DirectorSourceBinding>, String> {
    if used_asset_ids.len() > 1_000 {
        return Err(rebuild_error("Workflow dùng quá 1.000 media"));
    }
    let mut referenced = BTreeSet::new();
    for asset_id in used_asset_ids {
        if uuid::Uuid::parse_str(asset_id).is_err() {
            return Err(rebuild_error(format!(
                "Workflow asset id không hợp lệ: {asset_id}"
            )));
        }
        if !referenced.insert(asset_id.as_str()) {
            return Err(rebuild_error(format!(
                "Workflow dùng trùng asset id: {asset_id}"
            )));
        }
    }
    bind_referenced_sources(project, &referenced)
}

fn bind_referenced_sources(
    project: &CreatorProject,
    referenced: &BTreeSet<&str>,
) -> Result<Vec<DirectorSourceBinding>, String> {
    let catalog = catalog_by_id(&project.assets)?;
    referenced
        .iter()
        .map(|asset_id| {
            let asset = catalog.get(asset_id).ok_or_else(|| {
                rebuild_error(format!(
                    "Bản dựng trỏ asset không còn trong Library: {asset_id}"
                ))
            })?;
            let snapshot = snapshot_asset(asset)?;
            Ok(DirectorSourceBinding {
                asset_id: (*asset_id).to_owned(),
                canonical_path: snapshot.canonical_path.to_string_lossy().into_owned(),
                size_bytes: snapshot.size_bytes,
                modified_at_ms: snapshot.modified_at_ms,
                sha256: snapshot.sha256,
            })
        })
        .collect()
}

pub fn verify_ready_plan_source_bindings(project: &CreatorProject) -> Result<(), String> {
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| "Project chưa có DirectorPlan để kiểm tra nguồn".to_owned())?;
    ensure_current_ready_plan(project, plan)?;
    let referenced = referenced_asset_ids(plan);
    if referenced.is_empty() && plan.source_bindings.is_empty() {
        return Ok(());
    }
    if !referenced.is_empty() && plan.source_bindings.is_empty() {
        return Err(rebuild_error(
            "DirectorPlan thiếu khóa nguồn cho media đang dùng",
        ));
    }

    verify_bindings_for_referenced(project, &referenced, &plan.source_bindings)
}

pub fn verify_project_asset_source_bindings(
    project: &CreatorProject,
    bindings: &[DirectorSourceBinding],
) -> Result<(), String> {
    let referenced = bindings
        .iter()
        .map(|binding| binding.asset_id.as_str())
        .collect::<BTreeSet<_>>();
    verify_bindings_for_referenced(project, &referenced, bindings)
}

fn verify_bindings_for_referenced(
    project: &CreatorProject,
    referenced: &BTreeSet<&str>,
    source_bindings: &[DirectorSourceBinding],
) -> Result<(), String> {
    let mut bindings = BTreeMap::new();
    for binding in source_bindings {
        if bindings
            .insert(binding.asset_id.as_str(), binding)
            .is_some()
        {
            return Err(rebuild_error(format!(
                "DirectorPlan có khóa nguồn trùng asset: {}",
                binding.asset_id
            )));
        }
    }
    if bindings.len() != referenced.len()
        || bindings.keys().copied().collect::<BTreeSet<_>>() != *referenced
    {
        return Err(rebuild_error(
            "Khóa nguồn không khớp chính xác tập media bản dựng đang dùng",
        ));
    }

    let catalog = catalog_by_id(&project.assets)?;
    for asset_id in referenced {
        let asset = catalog.get(asset_id).ok_or_else(|| {
            rebuild_error(format!("Media đã khóa không còn trong Library: {asset_id}"))
        })?;
        let binding = bindings[asset_id];
        let current = snapshot_asset(asset)?;
        if binding.canonical_path != current.canonical_path.to_string_lossy()
            || binding.size_bytes != current.size_bytes
            || binding.modified_at_ms != current.modified_at_ms
            || binding.sha256 != current.sha256
        {
            return Err(rebuild_error(format!(
                "Media đã thay đổi sau khi tạo bản dựng: {}",
                asset.name
            )));
        }
    }
    Ok(())
}

fn ensure_current_ready_plan(project: &CreatorProject, plan: &DirectorPlan) -> Result<(), String> {
    if plan.status != DirectorPlanStatus::Ready {
        return Err("Chỉ khóa nguồn khi DirectorPlan đã ready".to_owned());
    }
    if plan.generation_input_hash != project.current_input_hash {
        return Err(rebuild_error(
            "DirectorPlan đã stale so với project hiện tại",
        ));
    }
    Ok(())
}

fn referenced_asset_ids(plan: &DirectorPlan) -> BTreeSet<&str> {
    plan.scenes
        .iter()
        .flat_map(|scene| &scene.asset_uses)
        .map(|asset_use| asset_use.asset_id.as_str())
        .collect()
}

fn catalog_by_id(assets: &[MediaAsset]) -> Result<BTreeMap<&str, &MediaAsset>, String> {
    let mut catalog = BTreeMap::new();
    for asset in assets {
        if catalog.insert(asset.id.as_str(), asset).is_some() {
            return Err(rebuild_error(format!(
                "Catalog có asset id bị trùng: {}",
                asset.id
            )));
        }
    }
    Ok(catalog)
}

fn snapshot_asset(asset: &MediaAsset) -> Result<FileSnapshot, String> {
    let requested = Path::new(&asset.path);
    let before_link = safe_symlink_metadata(requested, &asset.name)?;
    ensure_regular_not_symlink(&before_link, &asset.name)?;
    let before_path = safe_canonicalize(requested, &asset.name)?;
    if before_path.to_string_lossy() != asset.path {
        return Err(rebuild_error(format!(
            "Path media không còn là path canonical đã quét: {}",
            asset.name
        )));
    }
    let before_stat = safe_metadata(&before_path, &asset.name)?;
    ensure_regular(&before_stat, &asset.name)?;
    let before_mtime = modified_at_ms(&before_stat, &asset.name)?;
    if before_stat.len() != asset.size_bytes {
        return Err(rebuild_error(format!(
            "Kích thước media không khớp catalog: {}",
            asset.name
        )));
    }

    let mut file = File::open(&before_path).map_err(|error| io_error("mở", &asset.name, error))?;
    let opened_stat = file
        .metadata()
        .map_err(|error| io_error("đọc metadata", &asset.name, error))?;
    if !same_file_state(&before_stat, before_mtime, &opened_stat, &asset.name)? {
        return Err(rebuild_error(format!(
            "Path media bị đổi trong lúc mở: {}",
            asset.name
        )));
    }
    let sha256 = stream_sha256(&mut file, &asset.name)?;

    let after_link = safe_symlink_metadata(requested, &asset.name)?;
    ensure_regular_not_symlink(&after_link, &asset.name)?;
    let after_path = safe_canonicalize(requested, &asset.name)?;
    let after_stat = safe_metadata(&after_path, &asset.name)?;
    let opened_after = file
        .metadata()
        .map_err(|error| io_error("đọc lại metadata", &asset.name, error))?;
    if after_path != before_path
        || !same_file_state(&before_stat, before_mtime, &after_stat, &asset.name)?
        || !same_file_state(&before_stat, before_mtime, &opened_after, &asset.name)?
    {
        return Err(rebuild_error(format!(
            "Media bị đổi trong lúc tính hash: {}",
            asset.name
        )));
    }
    Ok(FileSnapshot {
        canonical_path: before_path,
        size_bytes: before_stat.len(),
        modified_at_ms: before_mtime,
        sha256,
    })
}

fn stream_sha256(file: &mut File, name: &str) -> Result<String, String> {
    let mut digest = Sha256::new();
    let mut buffer = [0_u8; HASH_BUFFER_BYTES];
    loop {
        let read = file
            .read(&mut buffer)
            .map_err(|error| io_error("đọc", name, error))?;
        if read == 0 {
            break;
        }
        digest.update(&buffer[..read]);
    }
    Ok(hex::encode(digest.finalize()))
}

fn same_file_state(
    expected: &Metadata,
    expected_mtime: u64,
    actual: &Metadata,
    name: &str,
) -> Result<bool, String> {
    Ok(actual.is_file()
        && expected.len() == actual.len()
        && expected_mtime == modified_at_ms(actual, name)?
        && same_file_identity(expected, actual))
}

#[cfg(windows)]
fn same_file_identity(expected: &Metadata, actual: &Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    expected.creation_time() == actual.creation_time()
}

#[cfg(unix)]
fn same_file_identity(expected: &Metadata, actual: &Metadata) -> bool {
    use std::os::unix::fs::MetadataExt;
    expected.dev() == actual.dev() && expected.ino() == actual.ino()
}

#[cfg(not(any(unix, windows)))]
fn same_file_identity(_expected: &Metadata, _actual: &Metadata) -> bool {
    true
}

fn modified_at_ms(metadata: &Metadata, name: &str) -> Result<u64, String> {
    let value = metadata
        .modified()
        .map_err(|error| io_error("đọc mtime", name, error))?
        .duration_since(UNIX_EPOCH)
        .map_err(|_| rebuild_error(format!("mtime media không hợp lệ: {name}")))?
        .as_millis();
    u64::try_from(value).map_err(|_| rebuild_error(format!("mtime media quá lớn: {name}")))
}

fn safe_symlink_metadata(path: &Path, name: &str) -> Result<Metadata, String> {
    fs::symlink_metadata(path).map_err(|error| io_error("đọc path", name, error))
}

fn safe_metadata(path: &Path, name: &str) -> Result<Metadata, String> {
    fs::metadata(path).map_err(|error| io_error("stat", name, error))
}

fn safe_canonicalize(path: &Path, name: &str) -> Result<PathBuf, String> {
    path.canonicalize()
        .map_err(|error| io_error("canonicalize", name, error))
}

fn ensure_regular_not_symlink(metadata: &Metadata, name: &str) -> Result<(), String> {
    if metadata.file_type().is_symlink() || !metadata.file_type().is_file() {
        return Err(rebuild_error(format!(
            "Media phải là file thường, không được là symlink: {name}"
        )));
    }
    Ok(())
}

fn ensure_regular(metadata: &Metadata, name: &str) -> Result<(), String> {
    if !metadata.is_file() {
        return Err(rebuild_error(format!(
            "Media không phải file thường: {name}"
        )));
    }
    Ok(())
}

fn io_error(action: &str, name: &str, error: std::io::Error) -> String {
    rebuild_error(format!("Không thể {action} media {name}: {error}"))
}

fn rebuild_error(message: impl AsRef<str>) -> String {
    format!("{}. {REBUILD_HINT}", message.as_ref())
}

#[cfg(test)]
#[path = "source_binding_tests.rs"]
mod tests;
