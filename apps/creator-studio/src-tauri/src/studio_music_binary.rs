use crate::commands::app_root;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::AppHandle;

const VERSION: &str = "2026.06.09";
const FILE_NAME: &str = "yt-dlp-2026.06.09.exe";
const DOWNLOAD_URL: &str =
    "https://github.com/yt-dlp/yt-dlp/releases/download/2026.06.09/yt-dlp.exe";
const SHA256: &str = "3a48cb955d55c8821b60ccbdbbc6f61bc958f2f3d3b7ad5eaf3d83a543293a27";
const MAX_BINARY_BYTES: usize = 25 * 1024 * 1024;
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(90);

#[cfg(feature = "wdio")]
pub(crate) fn trace_music_backend(stage: &str) {
    use std::io::Write;
    let Some(root) = std::env::var_os("CREATOR_E2E_ROOT").map(PathBuf::from) else {
        return;
    };
    let path = root.join("artifacts").join("music-backend-trace.log");
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{stage}");
    }
}

#[cfg(not(feature = "wdio"))]
pub(crate) fn trace_music_backend(_stage: &str) {}

fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

fn verify_binary(path: &Path) -> Result<bool, String> {
    if !path.exists() {
        return Ok(false);
    }
    let metadata =
        fs::symlink_metadata(path).map_err(|error| format!("Không đọc được yt-dlp: {error}"))?;
    if metadata.file_type().is_symlink()
        || !metadata.is_file()
        || metadata.len() == 0
        || metadata.len() > MAX_BINARY_BYTES as u64
    {
        return Err("yt-dlp cache không phải executable file hợp lệ".to_owned());
    }
    let bytes = fs::read(path).map_err(|error| format!("Không đọc được yt-dlp: {error}"))?;
    if sha256_hex(&bytes) != SHA256 {
        return Err(format!(
            "yt-dlp cache sai SHA-256; cần thay bằng bản chính thức {VERSION}: {}",
            path.display()
        ));
    }
    Ok(true)
}

fn shared_desktop_binary() -> Option<PathBuf> {
    let app_data = std::env::var_os("APPDATA").map(PathBuf::from)?;
    Some(
        app_data
            .join("Creator")
            .join("creator-data")
            .join("bin")
            .join(FILE_NAME),
    )
}

async fn download_verified_binary(target: &Path) -> Result<PathBuf, String> {
    trace_music_backend("binary-client-build-start");
    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(DOWNLOAD_TIMEOUT)
        .user_agent("Creator-Creator-Studio/0.1")
        .build()
        .map_err(|error| format!("Không khởi tạo được yt-dlp downloader: {error}"))?;
    trace_music_backend("binary-client-built");
    let bytes = tokio::time::timeout(DOWNLOAD_TIMEOUT, async {
        let mut response = client
            .get(DOWNLOAD_URL)
            .send()
            .await
            .map_err(|error| format!("Không tải được yt-dlp chính thức: {error}"))?
            .error_for_status()
            .map_err(|error| format!("GitHub từ chối tải yt-dlp: {error}"))?;
        trace_music_backend("binary-response-opened");
        if response
            .content_length()
            .is_some_and(|length| length > MAX_BINARY_BYTES as u64)
        {
            return Err("yt-dlp tải về vượt giới hạn 25 MiB".to_owned());
        }
        let mut bytes = Vec::with_capacity(
            response
                .content_length()
                .unwrap_or_default()
                .min(MAX_BINARY_BYTES as u64) as usize,
        );
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|error| format!("Không đọc được yt-dlp tải về: {error}"))?
        {
            if bytes.len().saturating_add(chunk.len()) > MAX_BINARY_BYTES {
                return Err("yt-dlp tải về vượt giới hạn 25 MiB".to_owned());
            }
            bytes.extend_from_slice(&chunk);
        }
        Ok(bytes)
    })
    .await
    .map_err(|_| "Tải yt-dlp chính thức quá 90 giây".to_owned())??;
    trace_music_backend("binary-body-complete");
    if bytes.is_empty() || bytes.len() > MAX_BINARY_BYTES || sha256_hex(&bytes) != SHA256 {
        return Err("yt-dlp tải về không khớp SHA-256 bản phát hành chính thức".to_owned());
    }
    let parent = target
        .parent()
        .ok_or_else(|| "yt-dlp cache không có thư mục cha".to_owned())?;
    fs::create_dir_all(parent).map_err(|error| format!("Không tạo được yt-dlp cache: {error}"))?;
    let partial = parent.join(format!("{FILE_NAME}.partial"));
    fs::write(&partial, &bytes).map_err(|error| format!("Không ghi được yt-dlp tạm: {error}"))?;
    fs::rename(&partial, target).map_err(|error| {
        format!(
            "Không publish được yt-dlp: {error}; file tạm: {}",
            partial.display()
        )
    })?;
    trace_music_backend("binary-published");
    verify_binary(target)?;
    target
        .canonicalize()
        .map_err(|error| format!("Không canonicalize được yt-dlp: {error}"))
}

pub async fn ensure_ytdlp(app: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(not(windows))]
    return Err("YouTube BGM standalone hiện chỉ hỗ trợ Windows".to_owned());

    #[cfg(windows)]
    {
        trace_music_backend("ensure-entry");
        let target = app_root(app)?.join("bin").join(FILE_NAME);
        if verify_binary(&target)? {
            return target.canonicalize().map_err(|error| error.to_string());
        }
        if let Some(shared) = shared_desktop_binary() {
            if verify_binary(&shared)? {
                return shared.canonicalize().map_err(|error| error.to_string());
            }
        }
        download_verified_binary(&target).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_or_tampered_cached_binary() {
        let dir = tempfile::tempdir().unwrap();
        let empty = dir.path().join(FILE_NAME);
        fs::write(&empty, []).unwrap();
        assert!(verify_binary(&empty).is_err());
        fs::write(&empty, b"not the official binary").unwrap();
        assert!(verify_binary(&empty).is_err());
    }

    #[test]
    fn pins_release_url_and_digest_together() {
        assert!(DOWNLOAD_URL.contains(VERSION));
        assert_eq!(SHA256.len(), 64);
    }
}
