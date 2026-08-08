use crate::domain::{CreatorProject, DirectorAssetRole};
use crate::temporal_error::TemporalEvidenceError;
use crate::temporal_jpeg::validate_temporal_jpeg;
use crate::temporal_manifest::{
    read_bounded, read_manifest, validate_manifest, MAX_TEMPORAL_SHEET_BYTES,
};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug)]
pub struct TemporalAttachment {
    pub attachment_index: usize,
    pub asset_id: String,
    pub first_timestamp_sec: f64,
    pub duration_sec: f64,
    pub candidates: Vec<TemporalCandidateEvidence>,
    pub sample_times_sec: Vec<f64>,
    pub sample_candidate_ids: Vec<String>,
}

#[derive(Clone, Debug)]
pub struct TemporalCandidateEvidence {
    pub id: String,
    pub start_sec: f64,
    pub end_sec: f64,
}

#[derive(Debug)]
pub struct CoveredTemporalUse {
    pub scene_id: String,
    pub asset_id: String,
    pub attachment_index: usize,
    pub duration_sec: f64,
    pub candidates: Vec<TemporalCandidateEvidence>,
}

#[derive(Debug)]
pub struct VerifiedTemporalEvidence {
    pub paths: Vec<PathBuf>,
    pub attachments: Vec<TemporalAttachment>,
    pub covered_uses: Vec<CoveredTemporalUse>,
    pub truncated: bool,
}

pub fn load_verified(
    project_dir: &Path,
    project: &CreatorProject,
) -> Result<VerifiedTemporalEvidence, TemporalEvidenceError> {
    let canonical_project = project_dir
        .canonicalize()
        .map_err(|error| TemporalEvidenceError::io(project_dir, error))?;
    let analysis_dir = project_dir.join(".runtime").join("temporal-analysis");
    let canonical_analysis = safe_canonical_dir(&analysis_dir, &canonical_project)?;
    let manifest_path =
        safe_canonical_file(&analysis_dir.join("manifest.json"), &canonical_analysis)?;
    let manifest = read_manifest(&manifest_path)?;
    validate_manifest(&manifest, project)?;
    let snapshot_dir = prepare_snapshot_dir(project_dir, &canonical_project)?;

    let mut paths = Vec::new();
    let mut attachments = Vec::new();
    for (index, sheet) in manifest.sheets.iter().enumerate() {
        if !sheet.usable {
            continue;
        }
        let source = &manifest.sources[index];
        let sheet_path =
            safe_canonical_file(&analysis_dir.join(&sheet.file_name), &canonical_analysis)?;
        let bytes = read_bounded(&sheet_path, MAX_TEMPORAL_SHEET_BYTES)?;
        if bytes.len() as u64 != sheet.byte_length || sha256_hex(&bytes) != sheet.sha256 {
            return Err(TemporalEvidenceError::Invalid(format!(
                "byteLength/hash sheet #{} không khớp",
                index + 1
            )));
        }
        validate_temporal_jpeg(&bytes)?;
        let snapshot = write_snapshot(
            &snapshot_dir.join(format!("temporal-sheet-{:02}.jpg", index + 1)),
            &bytes,
            &snapshot_dir,
        )?;
        let attachment_index = paths.len() + 1;
        paths.push(snapshot);
        attachments.push(TemporalAttachment {
            attachment_index,
            asset_id: source.asset_id.clone(),
            first_timestamp_sec: source.first_timestamp_sec.ok_or_else(|| {
                TemporalEvidenceError::Invalid("sheet usable thiếu firstTimestamp".to_owned())
            })?,
            duration_sec: source.duration_sec.ok_or_else(|| {
                TemporalEvidenceError::Invalid("sheet usable thiếu duration".to_owned())
            })?,
            candidates: source
                .candidates
                .iter()
                .map(|candidate| TemporalCandidateEvidence {
                    id: candidate.id.clone(),
                    start_sec: candidate.start_sec,
                    end_sec: candidate.end_sec,
                })
                .collect(),
            sample_times_sec: source.sample_times_sec.clone(),
            sample_candidate_ids: source.sample_candidate_ids.clone(),
        });
    }

    let attachment_by_asset: HashMap<&str, &TemporalAttachment> = attachments
        .iter()
        .map(|attachment| (attachment.asset_id.as_str(), attachment))
        .collect();
    let mut covered_uses = Vec::new();
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| TemporalEvidenceError::Invalid("project chưa có DirectorPlan".to_owned()))?;
    for scene in &plan.scenes {
        for asset_use in &scene.asset_uses {
            if asset_use.role != DirectorAssetRole::Visual {
                continue;
            }
            let Some(attachment) = attachment_by_asset.get(asset_use.asset_id.as_str()) else {
                continue;
            };
            covered_uses.push(CoveredTemporalUse {
                scene_id: scene.id.clone(),
                asset_id: asset_use.asset_id.clone(),
                attachment_index: attachment.attachment_index,
                duration_sec: attachment.duration_sec,
                candidates: attachment.candidates.clone(),
            });
        }
    }
    Ok(VerifiedTemporalEvidence {
        paths,
        attachments,
        covered_uses,
        truncated: manifest.truncated,
    })
}

fn safe_canonical_dir(path: &Path, root: &Path) -> Result<PathBuf, TemporalEvidenceError> {
    let metadata =
        fs::symlink_metadata(path).map_err(|error| TemporalEvidenceError::io(path, error))?;
    let canonical = path
        .canonicalize()
        .map_err(|error| TemporalEvidenceError::io(path, error))?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() || !canonical.starts_with(root) {
        return Err(TemporalEvidenceError::Invalid(format!(
            "thư mục temporal không an toàn: {}",
            path.display()
        )));
    }
    Ok(canonical)
}

fn safe_canonical_file(path: &Path, root: &Path) -> Result<PathBuf, TemporalEvidenceError> {
    let metadata =
        fs::symlink_metadata(path).map_err(|error| TemporalEvidenceError::io(path, error))?;
    let canonical = path
        .canonicalize()
        .map_err(|error| TemporalEvidenceError::io(path, error))?;
    if metadata.file_type().is_symlink() || !metadata.is_file() || !canonical.starts_with(root) {
        return Err(TemporalEvidenceError::Invalid(format!(
            "file temporal không an toàn: {}",
            path.display()
        )));
    }
    Ok(canonical)
}

fn prepare_snapshot_dir(
    project_dir: &Path,
    canonical_project: &Path,
) -> Result<PathBuf, TemporalEvidenceError> {
    let path = project_dir.join(".runtime").join("director-evidence");
    fs::create_dir_all(&path).map_err(|error| TemporalEvidenceError::io(&path, error))?;
    safe_canonical_dir(&path, canonical_project)
}

fn write_snapshot(
    path: &Path,
    bytes: &[u8],
    snapshot_dir: &Path,
) -> Result<PathBuf, TemporalEvidenceError> {
    if fs::symlink_metadata(path)
        .map(|metadata| metadata.file_type().is_symlink())
        .unwrap_or(false)
    {
        return Err(TemporalEvidenceError::Invalid(
            "snapshot temporal không được là symlink".to_owned(),
        ));
    }
    fs::write(path, bytes).map_err(|error| TemporalEvidenceError::io(path, error))?;
    let canonical = safe_canonical_file(path, snapshot_dir)?;
    let copied = read_bounded(&canonical, MAX_TEMPORAL_SHEET_BYTES)?;
    if copied != bytes {
        return Err(TemporalEvidenceError::Invalid(
            "snapshot temporal không byte-exact".to_owned(),
        ));
    }
    Ok(canonical)
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
