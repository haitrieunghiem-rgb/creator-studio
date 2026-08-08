use crate::tts_cache_io::{
    audio_record_name_matches, has_mp3_header, is_audio_name, is_hash, is_sidecar_name,
    safe_existing_dir, safe_existing_file, sha256_hex, sidecar_record_name_matches,
    write_audio_append_only, write_metadata_append_only, MAX_CACHE_RECORDS, MAX_DIRECTORY_ENTRIES,
    MAX_DURATION_MS, MAX_METADATA_BYTES,
};
use crate::tts_minimax::{MiniMaxAudio, MiniMaxTtsRequest, MAX_AUDIO_BYTES};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use thiserror::Error;

const CACHE_DIR: &str = "tts-cache-v1";
const CACHE_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CachedAudio {
    pub path: PathBuf,
    pub duration_ms: u64,
    pub sha256: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CacheLookup {
    Hit(CachedAudio),
    Miss,
    Rejected,
}

pub struct TtsCache {
    root: PathBuf,
}

impl TtsCache {
    pub fn open(project_dir: &Path) -> Result<Self, TtsCacheError> {
        let project_root = project_dir
            .canonicalize()
            .map_err(|_| TtsCacheError::InvalidRoot)?;
        if !project_root.is_dir() {
            return Err(TtsCacheError::InvalidRoot);
        }
        let requested = project_root.join(CACHE_DIR);
        fs::create_dir_all(&requested)?;
        let root = requested.canonicalize()?;
        if !root.starts_with(&project_root) || !root.is_dir() {
            return Err(TtsCacheError::InvalidRoot);
        }
        Ok(Self { root })
    }

    #[cfg(test)]
    pub(crate) fn root(&self) -> &Path {
        &self.root
    }

    pub fn lookup(&self, key: &str) -> CacheLookup {
        if !is_hash(key) {
            return CacheLookup::Rejected;
        }
        let requested = self.root.join(key);
        if !requested.exists() {
            return CacheLookup::Miss;
        }
        let Some(key_dir) = safe_existing_dir(&requested, &self.root) else {
            return CacheLookup::Rejected;
        };
        let Ok(entries) = fs::read_dir(&key_dir) else {
            return CacheLookup::Rejected;
        };
        let mut rejected = false;
        let mut metadata_count = 0;
        let mut scanned = 0;
        for result in entries {
            scanned += 1;
            if scanned > MAX_DIRECTORY_ENTRIES {
                return CacheLookup::Rejected;
            }
            let Ok(entry) = result else {
                rejected = true;
                continue;
            };
            let name = entry.file_name().to_string_lossy().into_owned();
            if is_audio_name(&name) {
                continue;
            }
            if !is_sidecar_name(&name) {
                rejected = true;
                continue;
            }
            metadata_count += 1;
            if metadata_count > MAX_CACHE_RECORDS {
                return CacheLookup::Rejected;
            }
            match load_record(&entry.path(), &key_dir, key) {
                Ok(hit) => return CacheLookup::Hit(hit),
                Err(()) => rejected = true,
            }
        }
        if rejected {
            CacheLookup::Rejected
        } else {
            CacheLookup::Miss
        }
    }

    pub fn store(&self, key: &str, audio: &MiniMaxAudio) -> Result<CachedAudio, TtsCacheError> {
        if !is_hash(key)
            || audio.bytes.is_empty()
            || audio.bytes.len() > MAX_AUDIO_BYTES
            || !has_mp3_header(&audio.bytes)
            || audio.duration_ms == 0
            || audio.duration_ms > MAX_DURATION_MS
        {
            return Err(TtsCacheError::InvalidEntry);
        }
        let requested = self.root.join(key);
        fs::create_dir_all(&requested)?;
        let key_dir =
            safe_existing_dir(&requested, &self.root).ok_or(TtsCacheError::InvalidRoot)?;
        let byte_sha256 = sha256_hex(&audio.bytes);
        let audio_path = write_audio_append_only(&key_dir, key, &byte_sha256, &audio.bytes)?;
        let audio_file = audio_path
            .file_name()
            .and_then(|name| name.to_str())
            .ok_or(TtsCacheError::InvalidEntry)?
            .to_owned();
        let metadata = CacheMetadata {
            schema_version: CACHE_SCHEMA_VERSION,
            cache_key: key.to_owned(),
            audio_file,
            byte_sha256: byte_sha256.clone(),
            duration_ms: audio.duration_ms,
            size_bytes: audio.bytes.len() as u64,
        };
        let bytes = serde_json::to_vec(&metadata).map_err(|_| TtsCacheError::InvalidEntry)?;
        if bytes.len() as u64 > MAX_METADATA_BYTES {
            return Err(TtsCacheError::InvalidEntry);
        }
        write_metadata_append_only(&key_dir, &bytes)?;
        Ok(CachedAudio {
            path: audio_path,
            duration_ms: audio.duration_ms,
            sha256: byte_sha256,
        })
    }
}

pub fn cache_key_for_request(request: &MiniMaxTtsRequest) -> Result<String, TtsCacheError> {
    let bytes = serde_json::to_vec(request).map_err(|_| TtsCacheError::InvalidEntry)?;
    Ok(sha256_hex(&bytes))
}

#[derive(Debug, Error)]
pub enum TtsCacheError {
    #[error("TTS cache root không hợp lệ")]
    InvalidRoot,
    #[error("TTS cache entry không hợp lệ")]
    InvalidEntry,
    #[error("TTS cache đã đạt giới hạn record append-only")]
    Capacity,
    #[error("TTS cache I/O thất bại")]
    Io(#[from] std::io::Error),
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct CacheMetadata {
    schema_version: u32,
    cache_key: String,
    audio_file: String,
    byte_sha256: String,
    duration_ms: u64,
    size_bytes: u64,
}

fn load_record(path: &Path, key_dir: &Path, key: &str) -> Result<CachedAudio, ()> {
    let path = safe_existing_file(path, key_dir).ok_or(())?;
    let metadata = path.metadata().map_err(|_| ())?;
    if metadata.len() == 0 || metadata.len() > MAX_METADATA_BYTES {
        return Err(());
    }
    let raw = fs::read(&path).map_err(|_| ())?;
    let record_name = path.file_name().and_then(|name| name.to_str()).ok_or(())?;
    if !sidecar_record_name_matches(record_name, &raw) {
        return Err(());
    }
    let meta: CacheMetadata = serde_json::from_slice(&raw).map_err(|_| ())?;
    if meta.schema_version != CACHE_SCHEMA_VERSION
        || meta.cache_key != key
        || !is_hash(&meta.byte_sha256)
        || !is_audio_name(&meta.audio_file)
        || !audio_record_name_matches(&meta.audio_file, key, &meta.byte_sha256)
        || meta.duration_ms == 0
        || meta.duration_ms > MAX_DURATION_MS
        || meta.size_bytes == 0
        || meta.size_bytes > MAX_AUDIO_BYTES as u64
    {
        return Err(());
    }
    let audio_path = safe_existing_file(&key_dir.join(&meta.audio_file), key_dir).ok_or(())?;
    let file_meta = audio_path.metadata().map_err(|_| ())?;
    if file_meta.len() != meta.size_bytes {
        return Err(());
    }
    let bytes = fs::read(&audio_path).map_err(|_| ())?;
    if !has_mp3_header(&bytes) || sha256_hex(&bytes) != meta.byte_sha256 {
        return Err(());
    }
    Ok(CachedAudio {
        path: audio_path,
        duration_ms: meta.duration_ms,
        sha256: meta.byte_sha256,
    })
}
