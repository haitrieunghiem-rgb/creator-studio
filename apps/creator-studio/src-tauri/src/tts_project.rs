use crate::domain::{
    now_ms, CreatorProject, DirectorPlan, DirectorPlanStatus, VoiceArtifact, VoiceSettings,
};
use crate::store::{ProjectStore, StoreError};
use crate::tts_artifact_store::{
    canonical_project_dir, verify_existing_artifact_for_cache_key,
    verify_generated_artifact_for_cache_key,
};
use crate::tts_cache::cache_key_for_request;
use crate::tts_job_types::{TtsJobInput, TtsJobResult, TtsSceneArtifact, TtsSceneInput};
use crate::tts_minimax::{MiniMaxSettings, MiniMaxTtsRequest};
use crate::tts_narration::normalize_narration_for_minimax;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Debug)]
pub enum TtsProjectPreparation {
    Complete { artifact_paths: Vec<PathBuf> },
    Generate(TtsJobInput),
}

pub fn prepare_tts_project(
    project: &CreatorProject,
    project_dir: &Path,
) -> Result<TtsProjectPreparation, String> {
    project.validate()?;
    let plan = current_ready_plan(project)?;
    if let Some(artifact_paths) = complete_current_artifacts(project, project_dir, plan)? {
        return Ok(TtsProjectPreparation::Complete { artifact_paths });
    }
    Ok(TtsProjectPreparation::Generate(TtsJobInput {
        project_id: project.id.clone(),
        project_dir: canonical_project_dir(project_dir)?,
        expected_generation_input_hash: project.current_input_hash.clone(),
        project_generation_input_hash: plan.generation_input_hash.clone(),
        settings: minimax_settings(&project.voice.settings),
        scenes: plan
            .scenes
            .iter()
            .map(|scene| TtsSceneInput {
                scene_id: scene.id.clone(),
                narration: scene.narration.clone(),
            })
            .collect(),
    }))
}

pub fn append_tts_result(
    mut project: CreatorProject,
    project_dir: &Path,
    result: &TtsJobResult,
    generated_at_ms: u64,
) -> Result<CreatorProject, String> {
    if generated_at_ms == 0 {
        return Err("Thời điểm tạo TTS artifact không hợp lệ".to_owned());
    }
    let plan = current_ready_plan(&project)?;
    let request_keys = required_request_cache_keys(plan, &project.voice.settings)?;
    let mut generated = HashMap::new();
    for artifact in &result.artifacts {
        if artifact.generation_input_hash != project.current_input_hash
            || !request_keys.contains_key(artifact.scene_id.as_str())
            || generated
                .insert(artifact.scene_id.as_str(), artifact)
                .is_some()
        {
            return Err("Bộ TTS artifact không khớp DirectorPlan hiện tại".to_owned());
        }
    }
    if generated.len() != request_keys.len() {
        return Err("Bộ TTS artifact chưa đủ scene hiện tại".to_owned());
    }
    for (scene_id, cache_key) in request_keys {
        let artifact = generated
            .get(scene_id.as_str())
            .ok_or_else(|| "Bộ TTS artifact thiếu scene".to_owned())?;
        let canonical = verify_generated_artifact_for_cache_key(project_dir, artifact, &cache_key)?;
        let replacement = VoiceArtifact {
            scene_id: artifact.scene_id.clone(),
            path: canonical.to_string_lossy().into_owned(),
            duration_sec: artifact.duration_sec,
            sha256: artifact.sha256.clone(),
            generation_input_hash: artifact.generation_input_hash.clone(),
            generated_at_ms,
        };
        if let Some(existing) = project.voice.artifacts.iter_mut().find(|existing| {
            existing.scene_id == artifact.scene_id
                && existing.generation_input_hash == artifact.generation_input_hash
        }) {
            if same_artifact(existing, artifact, &canonical) {
                continue;
            }
            if verify_existing_artifact_for_cache_key(project_dir, existing, &cache_key).is_some() {
                return Err(format!(
                    "Voice artifact xung đột tại scene {}",
                    artifact.scene_id
                ));
            }
            *existing = replacement;
            continue;
        }
        project.voice.artifacts.push(replacement);
    }
    project.validate()?;
    Ok(project)
}

pub fn commit_tts_result(
    store: &ProjectStore,
    project_id: &str,
    expected_updated_at_ms: u64,
    result: &TtsJobResult,
) -> Result<CreatorProject, String> {
    let current = store.load(project_id).map_err(|error| error.to_string())?;
    if current.updated_at_ms != expected_updated_at_ms {
        return Err(StoreError::Conflict {
            project_id: project_id.to_owned(),
            expected: expected_updated_at_ms,
            actual: current.updated_at_ms,
        }
        .to_string());
    }
    let project_dir = store
        .project_dir(project_id)
        .map_err(|error| error.to_string())?;
    let updated = append_tts_result(current, &project_dir, result, now_ms())?;
    store
        .save_if_revision(updated, expected_updated_at_ms)
        .map_err(|error| error.to_string())
}

pub fn current_artifact_paths(
    project: &CreatorProject,
    project_dir: &Path,
) -> Result<Vec<PathBuf>, String> {
    let plan = current_ready_plan(project)?;
    complete_current_artifacts(project, project_dir, plan)?
        .ok_or_else(|| "Voice artifact hiện tại chưa đầy đủ hoặc không còn hợp lệ".to_owned())
}

fn current_ready_plan(project: &CreatorProject) -> Result<&DirectorPlan, String> {
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| "AI Director chưa tạo plan".to_owned())?;
    if plan.status != DirectorPlanStatus::Ready {
        return Err("AI Director còn cần làm rõ trước khi tạo giọng".to_owned());
    }
    if plan.generation_input_hash != project.current_input_hash {
        return Err("DirectorPlan không còn khớp input hiện tại".to_owned());
    }
    Ok(plan)
}

fn complete_current_artifacts(
    project: &CreatorProject,
    project_dir: &Path,
    plan: &DirectorPlan,
) -> Result<Option<Vec<PathBuf>>, String> {
    let request_keys = required_request_cache_keys(plan, &project.voice.settings)?;
    let artifacts: HashMap<&str, &VoiceArtifact> = project
        .voice
        .artifacts
        .iter()
        .filter(|artifact| artifact.generation_input_hash == project.current_input_hash)
        .map(|artifact| (artifact.scene_id.as_str(), artifact))
        .collect();
    let mut paths = Vec::with_capacity(request_keys.len());
    for (scene_id, cache_key) in request_keys {
        let Some(artifact) = artifacts.get(scene_id.as_str()) else {
            return Ok(None);
        };
        let Some(path) = verify_existing_artifact_for_cache_key(project_dir, artifact, &cache_key)
        else {
            return Ok(None);
        };
        paths.push(path);
    }
    Ok(Some(paths))
}

fn required_request_cache_keys(
    plan: &DirectorPlan,
    settings: &VoiceSettings,
) -> Result<HashMap<String, String>, String> {
    let settings = minimax_settings(settings);
    plan.scenes
        .iter()
        .filter_map(|scene| {
            let narration = normalize_narration_for_minimax(&scene.narration);
            (!narration.is_empty()).then_some((scene, narration))
        })
        .map(|(scene, narration)| {
            let request = MiniMaxTtsRequest::new(narration, settings.clone())
                .map_err(|error| error.to_string())?;
            let key = cache_key_for_request(&request).map_err(|error| error.to_string())?;
            Ok((scene.id.clone(), key))
        })
        .collect()
}

fn minimax_settings(settings: &VoiceSettings) -> MiniMaxSettings {
    MiniMaxSettings {
        model: settings.model.clone(),
        voice_id: settings.voice_id.clone(),
        speed: settings.speed,
        volume: settings.volume,
        pitch: settings.pitch,
    }
}

fn same_artifact(existing: &VoiceArtifact, generated: &TtsSceneArtifact, path: &Path) -> bool {
    Path::new(&existing.path) == path
        && existing.sha256 == generated.sha256
        && existing.duration_sec == generated.duration_sec
}

#[cfg(test)]
#[path = "tts_project_tests.rs"]
mod tests;
