use crate::director_evidence_validation::{
    read_bounded, read_manifest, select_evenly_spaced, sha256_hex, validate_cell,
    validate_file_name, validate_manifest_shape,
};
use crate::domain::{CreatorProject, MediaAsset};
use std::path::{Path, PathBuf};
use std::{collections::HashSet, fs};
use thiserror::Error;

const MAX_ATTACHMENTS: usize = 20;
const MAX_DIRECT_IMAGES: usize = 16;
const MAX_IMAGE_BYTES: u64 = 20 * 1024 * 1024;
const MAX_SHEET_BYTES: u64 = 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 32 * 1024 * 1024;
#[derive(Debug, Error)]
pub enum EvidenceError {
    #[error("Phân tích video chưa sẵn sàng: {0}")]
    Invalid(String),
    #[error("Không thể đọc bằng chứng AI tại {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
}

pub struct DirectorEvidence {
    pub paths: Vec<PathBuf>,
    pub descriptions: Vec<String>,
    pub visible_visual_ids: HashSet<String>,
    pub video_note: String,
}

pub fn load(
    project_dir: &Path,
    project: &CreatorProject,
) -> Result<DirectorEvidence, EvidenceError> {
    let snapshot_dir = prepare_snapshot_dir(project_dir)?;
    let videos: Vec<&MediaAsset> = project
        .assets
        .iter()
        .filter(|asset| asset.kind == "video")
        .collect();
    let mut evidence = if videos.is_empty() {
        DirectorEvidence {
            paths: Vec::new(),
            descriptions: Vec::new(),
            visible_visual_ids: HashSet::new(),
            video_note: "Catalog không có video.".to_owned(),
        }
    } else {
        load_video_evidence(project_dir, &snapshot_dir, &videos)?
    };
    append_direct_images(&mut evidence, project, &snapshot_dir)?;
    Ok(evidence)
}

fn prepare_snapshot_dir(project_dir: &Path) -> Result<PathBuf, EvidenceError> {
    let canonical_project = fs::canonicalize(project_dir).map_err(|source| EvidenceError::Io {
        path: project_dir.to_path_buf(),
        source,
    })?;
    let snapshot_dir = project_dir.join(".runtime").join("director-evidence");
    fs::create_dir_all(&snapshot_dir).map_err(|source| EvidenceError::Io {
        path: snapshot_dir.clone(),
        source,
    })?;
    let canonical = fs::canonicalize(&snapshot_dir).map_err(|source| EvidenceError::Io {
        path: snapshot_dir,
        source,
    })?;
    if !canonical.starts_with(canonical_project) {
        return Err(EvidenceError::Invalid(
            "thư mục snapshot thoát khỏi project".to_owned(),
        ));
    }
    Ok(canonical)
}

fn load_video_evidence(
    project_dir: &Path,
    snapshot_dir: &Path,
    videos: &[&MediaAsset],
) -> Result<DirectorEvidence, EvidenceError> {
    let analysis_dir = project_dir.join(".runtime").join("media-analysis");
    let manifest_path = analysis_dir.join("manifest.json");
    let manifest = read_manifest(&manifest_path)?;
    let expected = select_evenly_spaced(videos);
    validate_manifest_shape(&manifest, videos.len(), &expected)?;
    let canonical_project = fs::canonicalize(project_dir).map_err(|source| EvidenceError::Io {
        path: project_dir.to_path_buf(),
        source,
    })?;
    let canonical_root = fs::canonicalize(&analysis_dir).map_err(|source| EvidenceError::Io {
        path: analysis_dir.clone(),
        source,
    })?;
    if !canonical_root.starts_with(&canonical_project) {
        return Err(EvidenceError::Invalid(
            "thư mục phân tích video thoát khỏi project".to_owned(),
        ));
    }
    let mut evidence = DirectorEvidence {
        paths: Vec::new(),
        descriptions: Vec::new(),
        visible_visual_ids: HashSet::new(),
        video_note: format!(
            "Đã xem được {}/{} video{}.",
            manifest.analyzed_video_assets,
            videos.len(),
            if manifest.truncated {
                "; catalog bị giới hạn"
            } else {
                ""
            }
        ),
    };
    let mut flat_index = 0;
    let mut total_bytes = 0_u64;
    for (sheet_index, sheet) in manifest.sheets.iter().enumerate() {
        validate_file_name(&sheet.file_name, sheet_index + 1)?;
        let path = analysis_dir.join(&sheet.file_name);
        let canonical = fs::canonicalize(&path).map_err(|source| EvidenceError::Io {
            path: path.clone(),
            source,
        })?;
        if !canonical.starts_with(&canonical_root) {
            return Err(EvidenceError::Invalid(
                "contact sheet thoát khỏi project".to_owned(),
            ));
        }
        let bytes = read_bounded(&canonical, MAX_SHEET_BYTES)?;
        if sha256_hex(&bytes) != sheet.sha256.to_ascii_lowercase() {
            return Err(EvidenceError::Invalid(format!(
                "hash contact sheet không khớp: {}",
                sheet.file_name
            )));
        }
        total_bytes += bytes.len() as u64;
        let mut mappings = Vec::new();
        for cell in &sheet.cells {
            let expected_asset = expected
                .get(flat_index)
                .ok_or_else(|| EvidenceError::Invalid("manifest có thừa video cell".to_owned()))?;
            validate_cell(cell, expected_asset, flat_index + 1)?;
            if cell.error.as_deref().unwrap_or_default().is_empty() {
                evidence.visible_visual_ids.insert(cell.asset_id.clone());
                let times = cell
                    .sample_times_sec
                    .iter()
                    .map(|time| format!("{time:.1}s"))
                    .collect::<Vec<_>>()
                    .join("/");
                mappings.push(format!(
                    "#{} = asset id {} (frames {times})",
                    cell.label, cell.asset_id
                ));
            } else {
                mappings.push(format!("#{} = không đọc được, cấm dùng", cell.label));
            }
            flat_index += 1;
        }
        let attachment_index = evidence.paths.len() + 1;
        let snapshot = write_snapshot(
            &snapshot_dir.join(format!("video-sheet-{}.jpg", sheet_index + 1)),
            &bytes,
            snapshot_dir,
        )?;
        evidence.paths.push(snapshot);
        evidence.descriptions.push(format!(
            "ảnh đính kèm {attachment_index} = contact sheet video: {}",
            mappings.join(", ")
        ));
    }
    if flat_index != expected.len() || total_bytes > MAX_TOTAL_BYTES {
        return Err(EvidenceError::Invalid(
            "manifest thiếu video cell hoặc vượt ngân sách attachment".to_owned(),
        ));
    }
    Ok(evidence)
}

fn append_direct_images(
    evidence: &mut DirectorEvidence,
    project: &CreatorProject,
    snapshot_dir: &Path,
) -> Result<(), EvidenceError> {
    let mut total_bytes = evidence
        .paths
        .iter()
        .filter_map(|path| fs::metadata(path).ok().map(|metadata| metadata.len()))
        .sum::<u64>();
    let mut image_count = 0;
    for asset in project.assets.iter().filter(|asset| asset.kind == "image") {
        if evidence.paths.len() >= MAX_ATTACHMENTS || image_count >= MAX_DIRECT_IMAGES {
            break;
        }
        let path = PathBuf::from(&asset.path);
        let extension = path
            .extension()
            .map(|value| value.to_string_lossy().to_ascii_lowercase());
        if !matches!(extension.as_deref(), Some("png" | "jpg" | "jpeg" | "webp")) {
            continue;
        }
        let Ok(bytes) = read_bounded(&path, MAX_IMAGE_BYTES) else {
            continue;
        };
        let size = bytes.len() as u64;
        if size != asset.size_bytes || total_bytes + size > MAX_TOTAL_BYTES {
            continue;
        }
        total_bytes += size;
        image_count += 1;
        let attachment_index = evidence.paths.len() + 1;
        let snapshot = write_snapshot(
            &snapshot_dir.join(format!("direct-image-{image_count}.{}", extension.unwrap())),
            &bytes,
            snapshot_dir,
        )?;
        evidence.paths.push(snapshot);
        evidence.descriptions.push(format!(
            "ảnh đính kèm {attachment_index} = asset id {}",
            asset.id
        ));
        evidence.visible_visual_ids.insert(asset.id.clone());
    }
    Ok(())
}

fn write_snapshot(
    path: &Path,
    bytes: &[u8],
    snapshot_dir: &Path,
) -> Result<PathBuf, EvidenceError> {
    if fs::symlink_metadata(path)
        .map(|metadata| metadata.file_type().is_symlink())
        .unwrap_or(false)
    {
        return Err(EvidenceError::Invalid(
            "snapshot attachment không được là symlink".to_owned(),
        ));
    }
    fs::write(path, bytes).map_err(|source| EvidenceError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    let canonical = fs::canonicalize(path).map_err(|source| EvidenceError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    if !canonical.starts_with(snapshot_dir) {
        return Err(EvidenceError::Invalid(
            "snapshot attachment thoát khỏi runtime an toàn".to_owned(),
        ));
    }
    Ok(canonical)
}

#[cfg(test)]
#[path = "director_evidence_tests.rs"]
mod tests;
