use crate::domain::{CreatorProject, DirectorAssetRole, DirectorPlan};
use crate::temporal_evidence::{TemporalCandidateEvidence, VerifiedTemporalEvidence};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalRangeRefinement {
    pub scene_id: String,
    pub asset_id: String,
    pub candidate_id: String,
    pub source_start_sec: f64,
    pub source_end_sec: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalRefinement {
    pub refinements: Vec<TemporalRangeRefinement>,
    pub note: String,
}

pub fn apply_refinement(
    output: &TemporalRefinement,
    project: &CreatorProject,
    evidence: &VerifiedTemporalEvidence,
) -> Result<DirectorPlan, String> {
    project.validate()?;
    if output.note.chars().count() > 2_000 {
        return Err("Temporal refinement note vượt 2.000 ký tự".to_owned());
    }
    if evidence.covered_uses.is_empty() {
        return Err("Không có video asset-use được temporal evidence phủ".to_owned());
    }
    let mut expected = HashMap::new();
    for covered in &evidence.covered_uses {
        let key = (covered.scene_id.clone(), covered.asset_id.clone());
        if expected.insert(key, covered).is_some() {
            return Err("Temporal evidence chứa scene/asset trùng".to_owned());
        }
    }
    if output.refinements.len() != expected.len() {
        return Err("Model phải trả đúng một refinement cho mỗi scene/asset được phủ".to_owned());
    }

    let mut seen = HashSet::new();
    let mut ranges = HashMap::new();
    for refinement in &output.refinements {
        let key = (refinement.scene_id.clone(), refinement.asset_id.clone());
        if !seen.insert(key.clone()) {
            return Err("Temporal refinement chứa scene/asset trùng".to_owned());
        }
        let covered = expected
            .get(&key)
            .ok_or_else(|| "Temporal refinement trỏ scene/asset không được phủ".to_owned())?;
        let candidate = covered
            .candidates
            .iter()
            .find(|candidate| candidate.id == refinement.candidate_id)
            .ok_or_else(|| "Temporal refinement trỏ candidate không được phủ".to_owned())?;
        validate_refinement_candidate(refinement, candidate)?;
        let start = refinement.source_start_sec;
        let end = refinement.source_end_sec;
        if !start.is_finite()
            || !end.is_finite()
            || start < 0.0
            || end <= start
            || end > covered.duration_sec
            || end - start + 1e-9 < 0.1
        {
            return Err(format!(
                "Source range temporal không hợp lệ cho scene {} asset {}",
                refinement.scene_id, refinement.asset_id
            ));
        }
        if let Some(required) =
            required_no_loop_coverage(project, &refinement.scene_id, &refinement.asset_id)?
        {
            if end - start + 1e-9 < required {
                return Err(format!(
                    "Source range temporal không phủ đủ slot {:.3}s cho scene {} asset {}",
                    required, refinement.scene_id, refinement.asset_id
                ));
            }
        }
        ranges.insert(key, (start, end));
    }

    let mut plan = project
        .director_plan
        .clone()
        .ok_or_else(|| "Project chưa có DirectorPlan".to_owned())?;
    for scene in &mut plan.scenes {
        for asset_use in &mut scene.asset_uses {
            let key = (scene.id.clone(), asset_use.asset_id.clone());
            let Some((start, end)) = ranges.get(&key) else {
                continue;
            };
            asset_use.source_start_sec = *start;
            asset_use.source_end_sec = Some(*end);
        }
    }
    let mut candidate = project.clone();
    candidate.director_plan = Some(plan.clone());
    candidate.validate()?;
    Ok(plan)
}

pub(crate) fn validate_refinement_candidate(
    refinement: &TemporalRangeRefinement,
    candidate: &TemporalCandidateEvidence,
) -> Result<(), String> {
    if refinement.candidate_id != candidate.id
        || refinement.source_start_sec + 1e-9 < candidate.start_sec
        || refinement.source_end_sec > candidate.end_sec + 1e-9
    {
        return Err(format!(
            "Source range temporal nằm ngoài candidate {}",
            candidate.id
        ));
    }
    Ok(())
}

fn required_no_loop_coverage(
    project: &CreatorProject,
    scene_id: &str,
    asset_id: &str,
) -> Result<Option<f64>, String> {
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| "Project chưa có DirectorPlan".to_owned())?;
    let scene = plan
        .scenes
        .iter()
        .find(|scene| scene.id == scene_id)
        .ok_or_else(|| "Temporal refinement trỏ scene không tồn tại".to_owned())?;
    let asset_use = scene
        .asset_uses
        .iter()
        .find(|asset_use| asset_use.asset_id == asset_id)
        .ok_or_else(|| "Temporal refinement trỏ asset-use không tồn tại".to_owned())?;
    if asset_use.r#loop {
        return Ok(None);
    }
    let visual_count = scene
        .asset_uses
        .iter()
        .filter(|asset_use| asset_use.role == DirectorAssetRole::Visual)
        .count();
    if visual_count == 0 {
        return Err("Scene temporal không có visual asset-use".to_owned());
    }
    Ok(Some(scene.duration_sec / visual_count as f64))
}
