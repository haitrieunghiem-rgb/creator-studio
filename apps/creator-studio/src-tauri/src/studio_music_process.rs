use crate::tts_job_types::CancellationToken;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

const MAX_SEARCH_CHARS: usize = 200;
const MAX_SEARCH_OUTPUT_BYTES: usize = 1_048_576;
const MAX_DOWNLOAD_STDERR_BYTES: usize = 32_768;
const SEARCH_TIMEOUT: Duration = Duration::from_secs(30);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(15 * 60);
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicSearchResult {
    pub video_id: String,
    pub title: String,
    pub duration: f64,
    pub thumbnail: String,
    pub uploader: String,
    pub view_count: u64,
}
#[derive(Deserialize)]
struct RawSearchResult {
    id: Option<String>,
    title: Option<String>,
    duration: Option<f64>,
    thumbnail: Option<String>,
    thumbnails: Option<Vec<RawThumbnail>>,
    uploader: Option<String>,
    channel: Option<String>,
    view_count: Option<u64>,
}
#[derive(Deserialize)]
struct RawThumbnail {
    url: Option<String>,
}
pub fn validate_search(query: &str, limit: Option<u8>) -> Result<(String, u8), String> {
    let query = query.trim();
    if query.is_empty()
        || query.chars().count() > MAX_SEARCH_CHARS
        || query.chars().any(char::is_control)
    {
        return Err("Từ khóa BGM phải có 1..200 ký tự và không chứa ký tự điều khiển".to_owned());
    }
    let limit = limit.unwrap_or(8);
    if !(1..=10).contains(&limit) {
        return Err("Mỗi lần chỉ tìm 1..10 bài BGM".to_owned());
    }
    Ok((query.to_owned(), limit))
}
pub fn validate_video_id(value: &str) -> Result<String, String> {
    let value = value.trim();
    if !(6..=32).contains(&value.len())
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
        || value.starts_with('-')
    {
        return Err("YouTube video ID không hợp lệ".to_owned());
    }
    Ok(value.to_owned())
}

pub fn safe_file_stem(title: &str, video_id: &str) -> String {
    let safe: String = title
        .trim()
        .chars()
        .take(80)
        .map(|ch| {
            if ch.is_control()
                || matches!(
                    ch,
                    '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' | '.'
                )
            {
                '_'
            } else {
                ch
            }
        })
        .collect();
    let safe = safe.trim_matches([' ', '_']).to_owned();
    if safe.chars().any(char::is_alphanumeric) {
        safe
    } else {
        video_id.to_owned()
    }
}

pub fn parse_search_output(output: &str) -> Result<Vec<MusicSearchResult>, String> {
    if output.len() > MAX_SEARCH_OUTPUT_BYTES {
        return Err("Kết quả tìm BGM vượt giới hạn an toàn".to_owned());
    }
    Ok(output
        .lines()
        .filter_map(|line| serde_json::from_str::<RawSearchResult>(line).ok())
        .filter_map(|item| {
            let video_id = validate_video_id(item.id.as_deref()?).ok()?;
            Some(MusicSearchResult {
                video_id,
                title: item.title.unwrap_or_else(|| "Không có tiêu đề".to_owned()),
                duration: item
                    .duration
                    .filter(|value| value.is_finite() && *value >= 0.0)
                    .unwrap_or(0.0),
                thumbnail: item
                    .thumbnail
                    .or_else(|| {
                        item.thumbnails?
                            .into_iter()
                            .find_map(|thumbnail| thumbnail.url)
                    })
                    .unwrap_or_default(),
                uploader: item.uploader.or(item.channel).unwrap_or_default(),
                view_count: item.view_count.unwrap_or(0),
            })
        })
        .collect())
}

fn hidden_command(program: &Path) -> Command {
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command
}

pub async fn search(
    binary: &Path,
    query: &str,
    limit: u8,
) -> Result<Vec<MusicSearchResult>, String> {
    let mut command = tokio::process::Command::from(hidden_command(binary));
    command
        .args([
            format!("ytsearch{limit}:{query}"),
            "--dump-single-json".to_owned(),
            "--flat-playlist".to_owned(),
            "--no-playlist".to_owned(),
            "--no-warnings".to_owned(),
            "--quiet".to_owned(),
            "--no-config".to_owned(),
        ])
        .kill_on_drop(true);
    let output = tokio::time::timeout(SEARCH_TIMEOUT, command.output())
        .await
        .map_err(|_| "yt-dlp tìm BGM quá 30 giây".to_owned())?
        .map_err(|error| format!("Không chạy được yt-dlp: {error}"))?;
    if output.stdout.len() > MAX_SEARCH_OUTPUT_BYTES {
        return Err("Kết quả tìm BGM vượt giới hạn an toàn".to_owned());
    }
    if !output.status.success() {
        return Err(format!(
            "yt-dlp tìm BGM thất bại: {}",
            String::from_utf8_lossy(&output.stderr)
                .chars()
                .take(400)
                .collect::<String>()
        ));
    }
    let document: serde_json::Value = serde_json::from_slice(&output.stdout)
        .map_err(|_| "yt-dlp trả kết quả tìm BGM không hợp lệ".to_owned())?;
    let lines = document
        .get("entries")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|item| serde_json::to_string(item).ok())
        .collect::<Vec<_>>()
        .join("\n");
    parse_search_output(&lines)
}

fn output_path(root: &Path, title: &str, video_id: &str) -> Result<PathBuf, String> {
    let directory = root.join("_assets").join("bgm");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Không tạo được folder BGM trong Library: {error}"))?;
    let directory = directory
        .canonicalize()
        .map_err(|error| format!("Không kiểm tra được folder BGM: {error}"))?;
    if !directory.starts_with(root) {
        return Err("Folder BGM thoát khỏi Library".to_owned());
    }
    Ok(directory.join(format!(
        "{}_{}.m4a",
        safe_file_stem(title, video_id),
        video_id
    )))
}

fn valid_existing_output(root: &Path, path: &Path) -> Result<Option<PathBuf>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let metadata = fs::symlink_metadata(path)
        .map_err(|error| format!("Không đọc được BGM đã tải: {error}"))?;
    if metadata.file_type().is_symlink() || !metadata.is_file() || metadata.len() == 0 {
        return Err("BGM đã tải không phải regular file hợp lệ".to_owned());
    }
    let canonical = path.canonicalize().map_err(|error| error.to_string())?;
    if !canonical.starts_with(root) {
        return Err("BGM đã tải nằm ngoài Library".to_owned());
    }
    Ok(Some(canonical))
}

pub fn download(
    binary: &Path,
    root: &Path,
    video_id: &str,
    title: &str,
    cancellation: &CancellationToken,
    mut progress: impl FnMut(f64, String),
) -> Result<PathBuf, String> {
    let output = output_path(root, title, video_id)?;
    if let Some(existing) = valid_existing_output(root, &output)? {
        progress(1.0, "Đã có trong Library".to_owned());
        return Ok(existing);
    }
    let mut child = hidden_command(binary)
        .args([
            format!("https://www.youtube.com/watch?v={video_id}"),
            "--format".to_owned(),
            "bestaudio[ext=m4a]".to_owned(),
            "--output".to_owned(),
            output.to_string_lossy().into_owned(),
            "--no-playlist".to_owned(),
            "--no-warnings".to_owned(),
            "--newline".to_owned(),
            "--no-config".to_owned(),
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Không chạy được yt-dlp: {error}"))?;
    let (sender, receiver) = mpsc::channel();
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Không đọc được yt-dlp stdout".to_owned())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "Không đọc được yt-dlp stderr".to_owned())?;
    let out_sender = sender.clone();
    let out_thread = thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let _ = out_sender.send((true, line));
        }
    });
    let err_thread = thread::spawn(move || {
        for line in BufReader::new(stderr).lines().map_while(Result::ok) {
            let _ = sender.send((false, line));
        }
    });
    let started = Instant::now();
    let mut error_text = String::new();
    let status = loop {
        while let Ok((is_stdout, line)) = receiver.try_recv() {
            if is_stdout {
                if let Some(value) = line
                    .strip_prefix("[download]")
                    .and_then(|text| text.trim().split('%').next())
                    .and_then(|text| text.trim().parse::<f64>().ok())
                {
                    progress((value / 100.0).clamp(0.0, 0.99), format!("Tải {value:.1}%"));
                }
            } else if error_text.len() < MAX_DOWNLOAD_STDERR_BYTES {
                error_text.push_str(&line);
                error_text.push('\n');
            }
        }
        if cancellation.is_canceled() || started.elapsed() > DOWNLOAD_TIMEOUT {
            let _ = child.kill();
            let _ = child.wait();
            return Err(if cancellation.is_canceled() {
                "Đã hủy tải BGM"
            } else {
                "Tải BGM quá 15 phút"
            }
            .to_owned());
        }
        if let Some(status) = child.try_wait().map_err(|error| error.to_string())? {
            break status;
        }
        thread::sleep(Duration::from_millis(80));
    };
    let _ = out_thread.join();
    let _ = err_thread.join();
    if !status.success() {
        return Err(format!(
            "yt-dlp tải BGM thất bại: {}",
            error_text
                .chars()
                .rev()
                .take(500)
                .collect::<String>()
                .chars()
                .rev()
                .collect::<String>()
        ));
    }
    let saved = valid_existing_output(root, &output)?
        .ok_or_else(|| "yt-dlp hoàn tất nhưng không có file BGM".to_owned())?;
    progress(1.0, "Hoàn tất".to_owned());
    Ok(saved)
}

#[cfg(test)]
#[path = "studio_music_process_tests.rs"]
mod tests;
