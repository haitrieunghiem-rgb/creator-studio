use crate::domain::{CreatorProject, MediaAsset};
use crate::library::media_kind;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;
use thiserror::Error;
use uuid::Uuid;

#[cfg(test)]
#[path = "test_support.rs"]
mod test_support;

#[derive(Debug, Error)]
pub enum AssetProvenanceError {
    #[error("Catalog media không hợp lệ: {0}")]
    Invalid(String),
    #[error("Không thể kiểm tra media tại {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
}

pub fn verify_library_folder(
    app: &AppHandle,
    folder: &str,
) -> Result<PathBuf, AssetProvenanceError> {
    let requested = PathBuf::from(folder.trim());
    let root = requested
        .canonicalize()
        .map_err(|source| AssetProvenanceError::Io {
            path: requested,
            source,
        })?;
    if !root.is_dir() {
        return Err(AssetProvenanceError::Invalid(format!(
            "đường dẫn không phải thư mục: {}",
            root.display()
        )));
    }
    if !app.fs_scope().is_allowed(&root) {
        return Err(AssetProvenanceError::Invalid(
            "thư mục chưa được chọn qua hộp thoại của Creator Studio".to_owned(),
        ));
    }
    Ok(root)
}

pub fn verify_project_catalog(
    app: &AppHandle,
    project: &CreatorProject,
) -> Result<(), AssetProvenanceError> {
    let Some(folder) = project.library_folder.as_deref() else {
        if project.assets.is_empty() {
            return Ok(());
        }
        return Err(AssetProvenanceError::Invalid(
            "project có media nhưng chưa có thư mục Library".to_owned(),
        ));
    };
    let root = verify_library_folder(app, folder)?;
    validate_assets_under_root(&root, &project.assets, |path| {
        app.fs_scope().is_allowed(path)
    })
}

fn validate_assets_under_root(
    root: &Path,
    assets: &[MediaAsset],
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<(), AssetProvenanceError> {
    let mut ids = HashSet::new();
    let mut paths = HashSet::new();
    for asset in assets {
        let requested = PathBuf::from(&asset.path);
        let canonical = requested
            .canonicalize()
            .map_err(|source| AssetProvenanceError::Io {
                path: requested,
                source,
            })?;
        if !canonical.starts_with(root) || !is_allowed(&canonical) {
            return Err(AssetProvenanceError::Invalid(format!(
                "media nằm ngoài Library đã cấp quyền: {}",
                canonical.display()
            )));
        }
        let metadata = canonical
            .metadata()
            .map_err(|source| AssetProvenanceError::Io {
                path: canonical.clone(),
                source,
            })?;
        let path_text = canonical.to_string_lossy().into_owned();
        let expected_id = Uuid::new_v5(&Uuid::NAMESPACE_URL, path_text.as_bytes()).to_string();
        let expected_kind = media_kind(&canonical);
        let expected_name = canonical.file_name().map(|name| name.to_string_lossy());
        if asset.path != path_text
            || asset.id != expected_id
            || expected_kind != Some(asset.kind.as_str())
            || expected_name.as_deref() != Some(asset.name.as_str())
            || metadata.len() != asset.size_bytes
            || !ids.insert(asset.id.as_str())
            || !paths.insert(asset.path.as_str())
        {
            return Err(AssetProvenanceError::Invalid(format!(
                "media không khớp catalog đã quét: {}",
                asset.name
            )));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::test_support::TestDir;
    use super::*;
    use std::fs;

    fn fixture() -> (TestDir, MediaAsset) {
        let root = TestDir::new("creator-provenance");
        let path = root.join("ảnh.png");
        fs::write(&path, b"image").expect("fixture image");
        let canonical = path.canonicalize().expect("canonical image");
        let path_text = canonical.to_string_lossy().into_owned();
        let asset = MediaAsset {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, path_text.as_bytes()).to_string(),
            path: path_text,
            name: "ảnh.png".to_owned(),
            kind: "image".to_owned(),
            size_bytes: 5,
        };
        (root, asset)
    }

    #[test]
    fn accepts_exact_scanned_asset() {
        let (root, asset) = fixture();
        validate_assets_under_root(&root, &[asset], |_| true).expect("valid catalog");
    }

    #[test]
    fn rejects_tampered_path_or_metadata() {
        let (root, mut asset) = fixture();
        asset.size_bytes += 1;
        let error = validate_assets_under_root(&root, &[asset], |_| true)
            .expect_err("tampered metadata must fail");
        assert!(error.to_string().contains("không khớp catalog"));
    }

    #[test]
    fn rejects_asset_outside_library_root() {
        let (root, _) = fixture();
        let (_outside_root, outside) = fixture();
        let error = validate_assets_under_root(&root, &[outside], |_| true)
            .expect_err("outside asset must fail");
        assert!(error.to_string().contains("nằm ngoài Library"));
    }
}
