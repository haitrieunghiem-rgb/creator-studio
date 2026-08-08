use crate::tts_cache::CachedAudio;
use crate::tts_job_types::{TtsJobError, TtsJobInput, TtsSceneArtifact, MAX_TTS_SCENES};
use crate::tts_minimax::MiniMaxTtsRequest;
use std::collections::HashSet;

pub(crate) fn validate_input(input: &TtsJobInput) -> Result<(), TtsJobError> {
    if input.expected_generation_input_hash != input.project_generation_input_hash {
        return Err(TtsJobError::StaleGeneration);
    }
    if !is_hash(&input.expected_generation_input_hash)
        || input.project_id.trim().is_empty()
        || input.project_id.chars().count() > 160
        || input.scenes.len() > MAX_TTS_SCENES
    {
        return Err(TtsJobError::InvalidInput("project contract"));
    }
    MiniMaxTtsRequest::new("validation", input.settings.clone())
        .map_err(|_| TtsJobError::InvalidInput("voice settings"))?;
    let mut scene_ids = HashSet::new();
    if input.scenes.iter().any(|scene| {
        scene.scene_id.trim().is_empty()
            || scene.scene_id.chars().count() > 160
            || !scene_ids.insert(scene.scene_id.as_str())
    }) {
        return Err(TtsJobError::InvalidInput("scene contract"));
    }
    Ok(())
}

pub(crate) fn max_expected_duration_ms(narration: &str, speed: f64) -> u64 {
    let utf16_units = narration.encode_utf16().count() as f64;
    ((utf16_units * 220.0 + 4_000.0) / speed.max(0.5)).ceil() as u64
}

pub(crate) fn to_artifact(
    scene_id: &str,
    generation_hash: &str,
    cached: &CachedAudio,
) -> TtsSceneArtifact {
    TtsSceneArtifact {
        scene_id: scene_id.to_owned(),
        path: cached.path.to_string_lossy().into_owned(),
        duration_sec: cached.duration_ms as f64 / 1_000.0,
        sha256: cached.sha256.clone(),
        generation_input_hash: generation_hash.to_owned(),
    }
}

fn is_hash(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}
