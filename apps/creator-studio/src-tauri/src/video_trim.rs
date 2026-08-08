use crate::commands::project_store;
use crate::domain::CreatorProject;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;
use uuid::Uuid;

const MAX_TRIM_SEC: f64 = 24.0 * 60.0 * 60.0;
const VIDEO_EXTENSIONS: &[&str] = &["mp4", "webm", "mkv", "mov", "m4v", "avi"];

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoTrimInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub source_path: String,
    pub start_sec: f64,
    pub end_sec: f64,
    pub output_format: String,
    pub custom_name: Option<String>,
    pub output_directory: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoTrimResult {
    pub output_path: String,
}

pub(crate) fn validate_trim_values(
    start_sec: f64,
    end_sec: f64,
    output_format: &str,
) -> Result<(), String> {
    if !start_sec.is_finite()
        || !end_sec.is_finite()
        || start_sec < 0.0
        || end_sec <= start_sec
        || end_sec - start_sec > MAX_TRIM_SEC
    {
        return Err("Khoảng cắt video không hợp lệ".to_owned());
    }
    if output_format != "source" && output_format != "mp4" {
        return Err("Định dạng cắt video không hợp lệ".to_owned());
    }
    Ok(())
}

pub(crate) fn validate_trim_input(
    project: &CreatorProject,
    input: &VideoTrimInput,
) -> Result<PathBuf, String> {
    if project.id != input.project_id || project.updated_at_ms != input.expected_updated_at_ms {
        return Err("Project hoặc revision cắt video đã stale".to_owned());
    }
    validate_trim_values(input.start_sec, input.end_sec, &input.output_format)?;
    let requested = PathBuf::from(input.source_path.trim());
    let link =
        fs::symlink_metadata(&requested).map_err(|_| "Không đọc được video cần cắt".to_owned())?;
    if link.file_type().is_symlink() || !link.is_file() || link.len() == 0 {
        return Err("Video cần cắt phải là regular file không rỗng, không symlink".to_owned());
    }
    let canonical = requested
        .canonicalize()
        .map_err(|_| "Không canonicalize được video cần cắt".to_owned())?;
    let in_catalog = project.assets.iter().any(|asset| {
        asset.kind == "video"
            && asset.size_bytes == link.len()
            && Path::new(&asset.path).canonicalize().ok().as_ref() == Some(&canonical)
    });
    let in_exports = project
        .export_records
        .iter()
        .any(|record| Path::new(&record.path).canonicalize().ok().as_ref() == Some(&canonical));
    if !in_catalog && !in_exports {
        return Err("Video không thuộc project hiện tại".to_owned());
    }
    Ok(canonical)
}

fn strip_video_extension(value: &str) -> &str {
    let path = Path::new(value);
    let extension = path.extension().and_then(|item| item.to_str());
    if extension.is_some_and(|ext| VIDEO_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str())) {
        path.file_stem()
            .and_then(|item| item.to_str())
            .unwrap_or(value)
    } else {
        value
    }
}

fn sanitize_name(value: &str) -> String {
    let safe: String = strip_video_extension(value.trim())
        .chars()
        .take(120)
        .map(|ch| {
            if matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || ch.is_control()
            {
                '_'
            } else {
                ch
            }
        })
        .collect();
    safe.trim_matches([' ', '.']).to_owned()
}

pub(crate) fn output_file_name(
    source: &Path,
    output_format: &str,
    custom_name: Option<&str>,
) -> Result<String, String> {
    let source_name = source
        .file_name()
        .and_then(|item| item.to_str())
        .ok_or_else(|| "Tên video nguồn không hợp lệ".to_owned())?;
    let base = sanitize_name(
        custom_name
            .filter(|value| !value.trim().is_empty())
            .unwrap_or(source_name),
    );
    if base.is_empty() {
        return Err("Tên video cắt không hợp lệ".to_owned());
    }
    let extension = if output_format == "mp4" {
        "mp4"
    } else {
        source
            .extension()
            .and_then(|item| item.to_str())
            .unwrap_or("mp4")
    };
    Ok(format!("{base}_cut.{extension}"))
}

fn next_output_path(directory: &Path, file_name: &str) -> PathBuf {
    let desired = directory.join(file_name);
    if !desired.exists() {
        return desired;
    }
    let path = Path::new(file_name);
    let stem = path
        .file_stem()
        .and_then(|item| item.to_str())
        .unwrap_or("video_cut");
    let extension = path
        .extension()
        .and_then(|item| item.to_str())
        .unwrap_or("mp4");
    for index in 1..=10_000 {
        let candidate = directory.join(format!("{stem}-{index}.{extension}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    directory.join(format!("{stem}-{}.{extension}", Uuid::new_v4()))
}

fn muxer_for_extension(extension: &str) -> Result<&'static str, String> {
    match extension.to_ascii_lowercase().as_str() {
        "mp4" | "m4v" => Ok("mp4"),
        "mov" => Ok("mov"),
        "webm" => Ok("webm"),
        "mkv" => Ok("matroska"),
        "avi" => Ok("avi"),
        _ => Err("Định dạng video nguồn không hỗ trợ cắt".to_owned()),
    }
}

pub(crate) fn validate_output_directory(value: &str) -> Result<PathBuf, String> {
    let requested = PathBuf::from(value.trim());
    if value.trim().is_empty() || !requested.is_absolute() {
        return Err("Thư mục lưu video phải là đường dẫn tuyệt đối".to_owned());
    }
    let metadata = fs::symlink_metadata(&requested)
        .map_err(|_| "Không đọc được thư mục lưu video đã chọn".to_owned())?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err("Thư mục lưu video phải là thư mục thật, không phải symlink".to_owned());
    }
    requested
        .canonicalize()
        .map_err(|_| "Không canonicalize được thư mục lưu video đã chọn".to_owned())?;
    Ok(requested)
}

async fn run_ffmpeg(app: &AppHandle, args: Vec<String>) -> Result<(), String> {
    let output = app
        .shell()
        .sidecar("ffmpeg")
        .map_err(|error| format!("Không tìm thấy FFmpeg sidecar: {error}"))?
        .args(args)
        .output()
        .await
        .map_err(|error| format!("Không chạy được FFmpeg: {error}"))?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    Err(format!(
        "FFmpeg cắt video thất bại: {}",
        stderr.lines().rev().take(3).collect::<Vec<_>>().join(" | ")
    ))
}

pub(crate) async fn execute_video_trim(
    app: &AppHandle,
    source: &Path,
    start_sec: f64,
    end_sec: f64,
    output_format: &str,
    custom_name: Option<&str>,
    output_dir: &Path,
) -> Result<VideoTrimResult, String> {
    validate_trim_values(start_sec, end_sec, output_format)?;
    let file_name = output_file_name(source, output_format, custom_name)?;
    let output_path = next_output_path(output_dir, &file_name);
    let extension = output_path
        .extension()
        .and_then(|item| item.to_str())
        .unwrap_or("mp4");
    let temporary = output_dir.join(format!(
        ".{}.trim-{}.partial",
        output_path
            .file_stem()
            .and_then(|item| item.to_str())
            .unwrap_or("video"),
        Uuid::new_v4()
    ));
    let muxer = muxer_for_extension(extension)?;
    let duration = end_sec - start_sec;
    let mut args = vec![
        "-hide_banner".to_owned(),
        "-loglevel".to_owned(),
        "error".to_owned(),
        "-ss".to_owned(),
        format!("{start_sec:.3}"),
        "-i".to_owned(),
        source.to_string_lossy().into_owned(),
        "-t".to_owned(),
        format!("{duration:.3}"),
        "-map".to_owned(),
        "0:v:0?".to_owned(),
        "-map".to_owned(),
        "0:a:0?".to_owned(),
    ];
    if output_format == "mp4" {
        args.extend(
            [
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "21",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-movflags",
                "+faststart",
            ]
            .map(str::to_owned),
        );
    } else {
        args.extend(["-c", "copy", "-ignore_unknown"].map(str::to_owned));
    }
    args.extend([
        "-avoid_negative_ts".to_owned(),
        "make_zero".to_owned(),
        "-f".to_owned(),
        muxer.to_owned(),
        "-n".to_owned(),
        temporary.to_string_lossy().into_owned(),
    ]);
    run_ffmpeg(app, args)
        .await
        .map_err(|error| format!("{error}; file tạm nếu có: {}", temporary.display()))?;
    run_ffmpeg(
        app,
        vec![
            "-hide_banner".to_owned(),
            "-v".to_owned(),
            "error".to_owned(),
            "-xerror".to_owned(),
            "-i".to_owned(),
            temporary.to_string_lossy().into_owned(),
            "-map".to_owned(),
            "0:v:0".to_owned(),
            "-t".to_owned(),
            duration.min(2.5).to_string(),
            "-f".to_owned(),
            "null".to_owned(),
            "-".to_owned(),
        ],
    )
    .await
    .map_err(|error| {
        format!(
            "Video cắt không giải mã được: {error}; file tạm: {}",
            temporary.display()
        )
    })?;
    fs::rename(&temporary, &output_path).map_err(|error| {
        format!(
            "Cắt xong nhưng không publish được file: {error}; file tạm: {}",
            temporary.display()
        )
    })?;
    Ok(VideoTrimResult {
        output_path: output_path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub async fn video_trim(app: AppHandle, input: VideoTrimInput) -> Result<VideoTrimResult, String> {
    let project = project_store(&app)?
        .load(&input.project_id)
        .map_err(|error| error.to_string())?;
    let source = validate_trim_input(&project, &input)?;
    let output_dir = if let Some(directory) = input
        .output_directory
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        validate_output_directory(directory)?
    } else {
        let directory = project
            .library_folder
            .as_deref()
            .map(PathBuf::from)
            .filter(|path| path.is_dir())
            .unwrap_or_else(|| source.parent().unwrap_or(Path::new(".")).to_path_buf())
            .join("Edited");
        fs::create_dir_all(&directory)
            .map_err(|error| format!("Không tạo được thư mục Edited: {error}"))?;
        directory
    };
    execute_video_trim(
        &app,
        &source,
        input.start_sec,
        input.end_sec,
        &input.output_format,
        input.custom_name.as_deref(),
        &output_dir,
    )
    .await
}
