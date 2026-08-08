use crate::domain::{CreatorProject, DirectorAssetRole, DirectorPlanStatus, MediaAsset};
use crate::temporal_error::TemporalEvidenceError;
use crate::temporal_manifest_types::{
    TemporalAnalysisStatus, TemporalCellStatus, TemporalManifest, TemporalManifestStatus,
    TemporalSheet, TemporalSource,
};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub const MAX_TEMPORAL_SHEET_BYTES: u64 = 1024 * 1024;
const MAX_MANIFEST_BYTES: u64 = 256 * 1024;
const MAX_SELECTED_VIDEOS: usize = 16;
const FRAME_COUNT: usize = 12;

pub struct SelectedVideos<'a> {
    pub total_unique: usize,
    pub assets: Vec<&'a MediaAsset>,
}

pub fn read_manifest(path: &Path) -> Result<TemporalManifest, TemporalEvidenceError> {
    let bytes = read_bounded(path, MAX_MANIFEST_BYTES)?;
    serde_json::from_slice(&bytes).map_err(|error| {
        TemporalEvidenceError::Invalid(format!("manifest JSON không hợp lệ: {error}"))
    })
}

pub fn read_bounded(path: &Path, max: u64) -> Result<Vec<u8>, TemporalEvidenceError> {
    let file = fs::File::open(path).map_err(|source| TemporalEvidenceError::io(path, source))?;
    let mut bytes = Vec::new();
    file.take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|source| TemporalEvidenceError::io(path, source))?;
    if bytes.is_empty() || bytes.len() as u64 > max {
        return Err(TemporalEvidenceError::Invalid(format!(
            "file vượt giới hạn {} bytes: {}",
            max,
            path.display()
        )));
    }
    Ok(bytes)
}

pub fn select_plan_videos(
    project: &CreatorProject,
) -> Result<SelectedVideos<'_>, TemporalEvidenceError> {
    project.validate().map_err(TemporalEvidenceError::Invalid)?;
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| TemporalEvidenceError::Invalid("project chưa có DirectorPlan".to_owned()))?;
    if plan.status != DirectorPlanStatus::Ready
        || plan.generation_input_hash != project.current_input_hash
    {
        return Err(TemporalEvidenceError::Invalid(
            "DirectorPlan chưa ready hoặc đã stale".to_owned(),
        ));
    }
    let by_id: HashMap<&str, &MediaAsset> = project
        .assets
        .iter()
        .map(|asset| (asset.id.as_str(), asset))
        .collect();
    let mut seen = HashSet::new();
    let mut ordered = Vec::new();
    for scene in &plan.scenes {
        for asset_use in &scene.asset_uses {
            if asset_use.role != DirectorAssetRole::Visual
                || !seen.insert(asset_use.asset_id.as_str())
            {
                continue;
            }
            let asset = by_id.get(asset_use.asset_id.as_str()).ok_or_else(|| {
                TemporalEvidenceError::Invalid("plan trỏ asset không tồn tại".to_owned())
            })?;
            if asset.kind == "video" {
                ordered.push(*asset);
            }
        }
    }
    Ok(SelectedVideos {
        total_unique: ordered.len(),
        assets: ordered.into_iter().take(MAX_SELECTED_VIDEOS).collect(),
    })
}

pub fn validate_manifest<'a>(
    manifest: &TemporalManifest,
    project: &'a CreatorProject,
) -> Result<SelectedVideos<'a>, TemporalEvidenceError> {
    let selected = select_plan_videos(project)?;
    if manifest.version != 2
        || manifest.status != TemporalManifestStatus::Ready
        || manifest.generation_input_hash != project.current_input_hash
        || !is_lower_hash(&manifest.generation_input_hash)
        || manifest.total_unique_video_assets != selected.total_unique
        || manifest.attempted_video_assets != selected.assets.len()
        || manifest.truncated != (selected.total_unique > selected.assets.len())
        || manifest.sources.len() != selected.assets.len()
        || manifest.sheets.len() != selected.assets.len()
    {
        return Err(TemporalEvidenceError::Invalid(
            "manifest không khớp DirectorPlan hiện tại".to_owned(),
        ));
    }

    let mut analyzed = 0;
    for (index, asset) in selected.assets.iter().enumerate() {
        let source = &manifest.sources[index];
        let sheet = &manifest.sheets[index];
        validate_source(source, asset, index)?;
        validate_sheet(sheet, source, index)?;
        analyzed += usize::from(sheet.usable);
    }
    if manifest.analyzed_video_assets != analyzed {
        return Err(TemporalEvidenceError::Invalid(
            "analyzedVideoAssets không khớp sheet usable".to_owned(),
        ));
    }
    Ok(selected)
}

fn validate_source(
    source: &TemporalSource,
    asset: &MediaAsset,
    index: usize,
) -> Result<(), TemporalEvidenceError> {
    let requested = PathBuf::from(&asset.path);
    let link_meta = fs::symlink_metadata(&requested)
        .map_err(|error| TemporalEvidenceError::io(&requested, error))?;
    let canonical = requested
        .canonicalize()
        .map_err(|error| TemporalEvidenceError::io(&requested, error))?;
    let metadata = canonical
        .metadata()
        .map_err(|error| TemporalEvidenceError::io(&canonical, error))?;
    let modified_at_ms = metadata
        .modified()
        .map_err(|error| TemporalEvidenceError::io(&canonical, error))?
        .duration_since(UNIX_EPOCH)
        .map_err(|_| TemporalEvidenceError::Invalid("mtime video không hợp lệ".to_owned()))?
        .as_millis();
    if link_meta.file_type().is_symlink()
        || !metadata.is_file()
        || canonical != requested
        || source.asset_id != asset.id
        || source.path != asset.path
        || source.size_bytes != asset.size_bytes
        || source.size_bytes != metadata.len()
        || source.modified_at_ms != modified_at_ms
    {
        return Err(TemporalEvidenceError::Invalid(format!(
            "source provenance #{} không khớp",
            index + 1
        )));
    }
    validate_sample_times(source, index)
}

fn validate_sample_times(
    source: &TemporalSource,
    index: usize,
) -> Result<(), TemporalEvidenceError> {
    match (source.first_timestamp_sec, source.duration_sec) {
        (None, None)
            if source.analysis_status == TemporalAnalysisStatus::Failed
                && source.candidates.is_empty()
                && source.sample_times_sec.is_empty()
                && source.sample_candidate_ids.is_empty() =>
        {
            Ok(())
        }
        (Some(first), Some(duration))
            if first.is_finite()
                && duration.is_finite()
                && (0.1..=86_400.0).contains(&duration)
                && (1..=4).contains(&source.candidates.len())
                && source.sample_times_sec.len() == FRAME_COUNT
                && source.sample_candidate_ids.len() == FRAME_COUNT =>
        {
            let mut candidate_ids = HashSet::new();
            for candidate in &source.candidates {
                if !is_candidate_id(&candidate.id)
                    || !candidate_ids.insert(candidate.id.as_str())
                    || !candidate.start_sec.is_finite()
                    || !candidate.end_sec.is_finite()
                    || candidate.start_sec < 0.0
                    || candidate.end_sec > duration
                    || candidate.end_sec - candidate.start_sec < 0.1
                {
                    return Err(TemporalEvidenceError::Invalid(format!(
                        "candidate source #{} không hợp lệ",
                        index + 1
                    )));
                }
            }
            for (sample_index, actual) in source.sample_times_sec.iter().enumerate() {
                let candidate_id = &source.sample_candidate_ids[sample_index];
                let candidate = source
                    .candidates
                    .iter()
                    .find(|candidate| &candidate.id == candidate_id)
                    .ok_or_else(|| {
                        TemporalEvidenceError::Invalid(format!(
                            "sampleCandidateId #{}:{} không tồn tại",
                            index + 1,
                            sample_index + 1
                        ))
                    })?;
                let offset = actual - first;
                if !actual.is_finite()
                    || (sample_index > 0 && *actual <= source.sample_times_sec[sample_index - 1])
                    || offset <= candidate.start_sec
                    || offset >= candidate.end_sec
                {
                    return Err(TemporalEvidenceError::Invalid(format!(
                        "sampleTimes #{}:{} nằm ngoài candidate",
                        index + 1,
                        sample_index + 1
                    )));
                }
            }
            let sampled_candidate_ids: HashSet<&str> = source
                .sample_candidate_ids
                .iter()
                .map(String::as_str)
                .collect();
            if sampled_candidate_ids != candidate_ids {
                return Err(TemporalEvidenceError::Invalid(format!(
                    "candidate coverage source #{} không khớp",
                    index + 1
                )));
            }
            Ok(())
        }
        _ => Err(TemporalEvidenceError::Invalid(format!(
            "metadata temporal source #{} không hợp lệ",
            index + 1
        ))),
    }
}

fn validate_sheet(
    sheet: &TemporalSheet,
    source: &TemporalSource,
    index: usize,
) -> Result<(), TemporalEvidenceError> {
    if sheet.asset_id != source.asset_id
        || sheet.file_name != format!("temporal-video-{:02}.jpg", index + 1)
        || !is_lower_hash(&sheet.sha256)
        || sheet.byte_length == 0
        || sheet.byte_length > MAX_TEMPORAL_SHEET_BYTES
        || sheet.cells.len() != FRAME_COUNT
    {
        return Err(TemporalEvidenceError::Invalid(format!(
            "sheet #{} không hợp lệ",
            index + 1
        )));
    }
    let mut decoded = 0;
    for (cell_index, cell) in sheet.cells.iter().enumerate() {
        let expected_time = source.sample_times_sec.get(cell_index).copied();
        let expected_candidate = source.sample_candidate_ids.get(cell_index);
        let time_matches = match (cell.timestamp_sec, expected_time) {
            (None, None) => true,
            (Some(actual), Some(expected)) => {
                actual.is_finite() && (actual - expected).abs() <= 1e-6
            }
            _ => false,
        };
        let state_matches = match cell.status {
            TemporalCellStatus::Decoded => cell.error.is_none() && cell.timestamp_sec.is_some(),
            TemporalCellStatus::Error => cell.error.is_some(),
        };
        if cell.index != cell_index + 1
            || cell.candidate_id.as_ref() != expected_candidate
            || !time_matches
            || !state_matches
        {
            return Err(TemporalEvidenceError::Invalid(format!(
                "cell #{}:{} không hợp lệ",
                index + 1,
                cell_index + 1
            )));
        }
        decoded += usize::from(cell.status == TemporalCellStatus::Decoded);
    }
    let derived = if decoded == FRAME_COUNT {
        TemporalAnalysisStatus::Complete
    } else if decoded == 0 {
        TemporalAnalysisStatus::Failed
    } else {
        TemporalAnalysisStatus::Partial
    };
    if sheet.status != derived
        || source.analysis_status != derived
        || sheet.usable != (derived == TemporalAnalysisStatus::Complete)
    {
        return Err(TemporalEvidenceError::Invalid(format!(
            "status/usable sheet #{} không khớp",
            index + 1
        )));
    }
    Ok(())
}

fn is_candidate_id(value: &str) -> bool {
    value.len() == 3
        && value.starts_with('c')
        && value[1..].bytes().all(|byte| byte.is_ascii_digit())
}

fn is_lower_hash(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}
