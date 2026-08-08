use crate::tts_cache::TtsCacheError;
use crate::tts_minimax::MAX_AUDIO_BYTES;
use sha2::{Digest, Sha256};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

pub(crate) const MAX_METADATA_BYTES: u64 = 16 * 1024;
pub(crate) const MAX_CACHE_RECORDS: usize = 32;
pub(crate) const MAX_DIRECTORY_ENTRIES: usize = MAX_CACHE_RECORDS * 3;
pub(crate) const MAX_DURATION_MS: u64 = 6 * 60 * 60 * 1000;

pub(crate) fn write_audio_append_only(
    key_dir: &Path,
    key: &str,
    byte_sha: &str,
    bytes: &[u8],
) -> Result<PathBuf, TtsCacheError> {
    for slot in 0..MAX_CACHE_RECORDS {
        let path = key_dir.join(audio_record_name(key, byte_sha, slot));
        match write_new(&path, bytes) {
            Ok(()) => return Ok(path.canonicalize()?),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                if existing_equals(&path, key_dir, bytes, MAX_AUDIO_BYTES as u64) {
                    return Ok(path.canonicalize()?);
                }
            }
            Err(error) => return Err(error.into()),
        }
    }
    Err(TtsCacheError::Capacity)
}

pub(crate) fn write_metadata_append_only(
    key_dir: &Path,
    bytes: &[u8],
) -> Result<(), TtsCacheError> {
    for slot in 0..MAX_CACHE_RECORDS {
        let path = key_dir.join(sidecar_record_name(bytes, slot));
        match write_new(&path, bytes) {
            Ok(()) => return Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                if existing_equals(&path, key_dir, bytes, MAX_METADATA_BYTES) {
                    return Ok(());
                }
            }
            Err(error) => return Err(error.into()),
        }
    }
    Err(TtsCacheError::Capacity)
}

pub(crate) fn audio_record_name_matches(value: &str, key: &str, byte_sha: &str) -> bool {
    (0..MAX_CACHE_RECORDS).any(|slot| value == audio_record_name(key, byte_sha, slot))
}

pub(crate) fn sidecar_record_name_matches(value: &str, bytes: &[u8]) -> bool {
    (0..MAX_CACHE_RECORDS).any(|slot| value == sidecar_record_name(bytes, slot))
}

fn audio_record_name(key: &str, byte_sha: &str, slot: usize) -> String {
    format!(
        "{}.mp3",
        sha256_hex(format!("audio:{key}:{byte_sha}:{slot}").as_bytes())
    )
}

fn sidecar_record_name(bytes: &[u8], slot: usize) -> String {
    format!(
        "{}.json",
        sha256_hex([bytes, &slot.to_le_bytes()].concat().as_slice())
    )
}

fn existing_equals(path: &Path, root: &Path, expected: &[u8], max_bytes: u64) -> bool {
    let Some(safe) = safe_existing_file(path, root) else {
        return false;
    };
    let Ok(metadata) = safe.metadata() else {
        return false;
    };
    if metadata.len() != expected.len() as u64 || metadata.len() > max_bytes {
        return false;
    }
    fs::read(safe).is_ok_and(|bytes| bytes == expected)
}

fn write_new(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = OpenOptions::new().write(true).create_new(true).open(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

pub(crate) fn safe_existing_dir(path: &Path, root: &Path) -> Option<PathBuf> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return None;
    }
    let canonical = path.canonicalize().ok()?;
    canonical.starts_with(root).then_some(canonical)
}

pub(crate) fn safe_existing_file(path: &Path, root: &Path) -> Option<PathBuf> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return None;
    }
    let canonical = path.canonicalize().ok()?;
    canonical.starts_with(root).then_some(canonical)
}

pub(crate) fn is_hash(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

pub(crate) fn is_audio_name(value: &str) -> bool {
    value.strip_suffix(".mp3").is_some_and(is_hash)
}

pub(crate) fn is_sidecar_name(value: &str) -> bool {
    value.strip_suffix(".json").is_some_and(is_hash)
}

pub(crate) fn has_mp3_header(bytes: &[u8]) -> bool {
    (bytes.len() >= 10 && bytes.starts_with(b"ID3"))
        || (bytes.len() >= 4 && bytes[0] == 0xff && bytes[1] & 0xe0 == 0xe0)
}

pub(crate) fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}
