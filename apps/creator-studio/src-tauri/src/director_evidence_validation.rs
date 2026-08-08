use crate::director_evidence::EvidenceError;
use crate::domain::MediaAsset;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Read;
use std::path::{Component, Path};

const MAX_MANIFEST_BYTES: u64 = 256 * 1024;
const MAX_SHEETS: usize = 4;
const MAX_VIDEOS: usize = 48;
const VIDEOS_PER_SHEET: usize = 12;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VideoManifest {
    pub version: u32,
    pub status: String,
    pub total_video_assets: usize,
    pub analyzed_video_assets: usize,
    pub attempted_video_assets: usize,
    pub truncated: bool,
    pub fingerprint: String,
    pub sources: Vec<VideoSource>,
    pub sheets: Vec<VideoSheet>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VideoSource {
    pub asset_id: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_at_ms: u128,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VideoSheet {
    pub file_name: String,
    pub sha256: String,
    pub cells: Vec<VideoCell>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VideoCell {
    pub label: usize,
    pub asset_id: String,
    pub sample_times_sec: Vec<f64>,
    pub error: Option<String>,
}

pub(crate) fn read_manifest(path: &Path) -> Result<VideoManifest, EvidenceError> {
    let bytes = read_bounded(path, MAX_MANIFEST_BYTES)?;
    serde_json::from_slice(&bytes)
        .map_err(|error| EvidenceError::Invalid(format!("manifest JSON không hợp lệ: {error}")))
}

pub(crate) fn validate_manifest_shape(
    manifest: &VideoManifest,
    total_videos: usize,
    expected: &[&MediaAsset],
) -> Result<(), EvidenceError> {
    validate_sources(manifest, expected)?;
    let expected_attempted = expected.len();
    let success_count = manifest
        .sheets
        .iter()
        .flat_map(|sheet| &sheet.cells)
        .filter(|cell| cell.error.as_deref().unwrap_or_default().is_empty())
        .count();
    let expected_sheets = expected_attempted.div_ceil(VIDEOS_PER_SHEET);
    if manifest.version != 1
        || manifest.status != "ready"
        || manifest.total_video_assets != total_videos
        || manifest.attempted_video_assets != expected_attempted
        || manifest.analyzed_video_assets != success_count
        || manifest.truncated != (expected_attempted < total_videos)
        || manifest.sheets.len() != expected_sheets
        || manifest.sheets.len() > MAX_SHEETS
        || manifest.fingerprint.len() != 12
        || !manifest
            .fingerprint
            .chars()
            .all(|character| character.is_ascii_hexdigit())
        || manifest
            .sheets
            .iter()
            .any(|sheet| sheet.cells.is_empty() || sheet.cells.len() > VIDEOS_PER_SHEET)
    {
        return Err(EvidenceError::Invalid(
            "manifest không khớp catalog video hiện tại".to_owned(),
        ));
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FingerprintSource<'a> {
    asset_id: &'a str,
    path: &'a str,
    size_bytes: u64,
    modified_at_ms: u128,
}

fn validate_sources(
    manifest: &VideoManifest,
    expected: &[&MediaAsset],
) -> Result<(), EvidenceError> {
    let mut fingerprint_sources = Vec::with_capacity(expected.len());
    for (index, asset) in expected.iter().enumerate() {
        let path = Path::new(&asset.path);
        let metadata = fs::metadata(path).map_err(|source| EvidenceError::Io {
            path: path.to_path_buf(),
            source,
        })?;
        let modified_at_ms = metadata
            .modified()
            .map_err(|source| EvidenceError::Io {
                path: path.to_path_buf(),
                source,
            })?
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|_| EvidenceError::Invalid("mtime video không hợp lệ".to_owned()))?
            .as_millis();
        let source = manifest
            .sources
            .get(index)
            .ok_or_else(|| EvidenceError::Invalid("manifest thiếu source provenance".to_owned()))?;
        if source.asset_id != asset.id
            || source.path != asset.path
            || source.size_bytes != asset.size_bytes
            || source.size_bytes != metadata.len()
            || source.modified_at_ms != modified_at_ms
        {
            return Err(EvidenceError::Invalid(
                "source provenance không khớp video hiện tại".to_owned(),
            ));
        }
        fingerprint_sources.push(FingerprintSource {
            asset_id: &asset.id,
            path: &asset.path,
            size_bytes: metadata.len(),
            modified_at_ms,
        });
    }
    if manifest.sources.len() != expected.len() {
        return Err(EvidenceError::Invalid(
            "manifest có thừa source provenance".to_owned(),
        ));
    }
    let bytes = serde_json::to_vec(&fingerprint_sources)
        .map_err(|error| EvidenceError::Invalid(error.to_string()))?;
    if manifest.fingerprint != sha256_hex(&bytes)[..12] {
        return Err(EvidenceError::Invalid(
            "fingerprint video không khớp catalog hiện tại".to_owned(),
        ));
    }
    Ok(())
}

pub(crate) fn validate_cell(
    cell: &VideoCell,
    expected_asset: &MediaAsset,
    expected_label: usize,
) -> Result<(), EvidenceError> {
    let failed = !cell.error.as_deref().unwrap_or_default().is_empty();
    let samples_valid = cell.sample_times_sec.len() == 3
        && cell
            .sample_times_sec
            .iter()
            .all(|value| value.is_finite() && *value >= 0.0);
    if cell.label != expected_label
        || cell.asset_id != expected_asset.id
        || (failed && !cell.sample_times_sec.is_empty())
        || (!failed && !samples_valid)
    {
        return Err(EvidenceError::Invalid(format!(
            "video cell #{expected_label} không khớp catalog"
        )));
    }
    Ok(())
}

pub(crate) fn validate_file_name(
    file_name: &str,
    expected_index: usize,
) -> Result<(), EvidenceError> {
    let path = Path::new(file_name);
    let safe_component = matches!(path.components().next(), Some(Component::Normal(_)))
        && path.components().count() == 1;
    if !safe_component || file_name != format!("video-contact-{expected_index}.jpg") {
        return Err(EvidenceError::Invalid(
            "tên contact sheet không an toàn".to_owned(),
        ));
    }
    Ok(())
}

pub(crate) fn select_evenly_spaced<'a>(videos: &[&'a MediaAsset]) -> Vec<&'a MediaAsset> {
    if videos.len() <= MAX_VIDEOS {
        return videos.to_vec();
    }
    (0..MAX_VIDEOS)
        .map(|index| {
            let position = index as f64 * (videos.len() - 1) as f64 / (MAX_VIDEOS - 1) as f64;
            videos[position.round() as usize]
        })
        .collect()
}

pub(crate) fn read_bounded(path: &Path, max_bytes: u64) -> Result<Vec<u8>, EvidenceError> {
    let file = fs::File::open(path).map_err(|source| EvidenceError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    let mut bytes = Vec::new();
    file.take(max_bytes + 1)
        .read_to_end(&mut bytes)
        .map_err(|source| EvidenceError::Io {
            path: path.to_path_buf(),
            source,
        })?;
    if bytes.is_empty() || bytes.len() as u64 > max_bytes {
        return Err(EvidenceError::Invalid(format!(
            "file bằng chứng vượt giới hạn: {}",
            path.display()
        )));
    }
    Ok(bytes)
}

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
