use crate::domain::VoiceArtifact;
use crate::tts_cache_io::{
    has_mp3_header, safe_existing_dir, safe_existing_file, sha256_hex, MAX_DURATION_MS,
};
use crate::tts_job_types::TtsSceneArtifact;
use crate::tts_minimax::MAX_AUDIO_BYTES;
use std::fs;
use std::path::{Path, PathBuf};

const CACHE_DIR: &str = "tts-cache-v1";

pub(crate) fn verify_existing_artifact_for_cache_key(
    project_dir: &Path,
    artifact: &VoiceArtifact,
    cache_key: &str,
) -> Option<PathBuf> {
    verify_audio_file_for_cache_key(project_dir, &artifact.path, &artifact.sha256, cache_key).ok()
}

pub(crate) fn verify_generated_artifact(
    project_dir: &Path,
    artifact: &TtsSceneArtifact,
) -> Result<PathBuf, String> {
    if !artifact.duration_sec.is_finite()
        || artifact.duration_sec < 0.01
        || artifact.duration_sec > MAX_DURATION_MS as f64 / 1_000.0
    {
        return Err("TTS artifact có duration không hợp lệ".to_owned());
    }
    verify_audio_file(project_dir, &artifact.path, &artifact.sha256)
}

pub(crate) fn verify_generated_artifact_for_cache_key(
    project_dir: &Path,
    artifact: &TtsSceneArtifact,
    cache_key: &str,
) -> Result<PathBuf, String> {
    let path = verify_generated_artifact(project_dir, artifact)?;
    ensure_cache_key_path(path, cache_key)
}

pub(crate) fn verify_audio_file_for_cache_key(
    project_dir: &Path,
    artifact_path: &str,
    expected_sha: &str,
    cache_key: &str,
) -> Result<PathBuf, String> {
    let path = verify_audio_file(project_dir, artifact_path, expected_sha)?;
    ensure_cache_key_path(path, cache_key)
}

pub(crate) fn verify_audio_file(
    project_dir: &Path,
    artifact_path: &str,
    expected_sha: &str,
) -> Result<PathBuf, String> {
    let project_root = canonical_project_dir(project_dir)?;
    let cache_root = safe_existing_dir(&project_root.join(CACHE_DIR), &project_root)
        .ok_or_else(|| "TTS cache project không hợp lệ".to_owned())?;
    let path = safe_existing_file(Path::new(artifact_path), &cache_root)
        .ok_or_else(|| "TTS artifact nằm ngoài cache project".to_owned())?;
    let metadata = path
        .metadata()
        .map_err(|_| "Không đọc được metadata TTS artifact".to_owned())?;
    if metadata.len() == 0 || metadata.len() > MAX_AUDIO_BYTES as u64 {
        return Err("Kích thước TTS artifact không hợp lệ".to_owned());
    }
    let bytes = fs::read(&path).map_err(|_| "Không đọc được TTS artifact".to_owned())?;
    if !has_mp3_header(&bytes) || sha256_hex(&bytes) != expected_sha {
        return Err("Nội dung TTS artifact không khớp checksum".to_owned());
    }
    Ok(path)
}

pub(crate) fn canonical_project_dir(project_dir: &Path) -> Result<PathBuf, String> {
    let canonical = project_dir
        .canonicalize()
        .map_err(|_| "Project directory không hợp lệ".to_owned())?;
    canonical
        .is_dir()
        .then_some(canonical)
        .ok_or_else(|| "Project directory không hợp lệ".to_owned())
}

fn ensure_cache_key_path(path: PathBuf, cache_key: &str) -> Result<PathBuf, String> {
    if path
        .parent()
        .and_then(Path::file_name)
        .and_then(|name| name.to_str())
        == Some(cache_key)
    {
        return Ok(path);
    }
    Err("TTS artifact không khớp request cache hiện tại".to_owned())
}
