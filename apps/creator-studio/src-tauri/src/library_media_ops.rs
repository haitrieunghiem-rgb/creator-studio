use crate::commands::project_store;
use crate::domain::CreatorProject;
use crate::library_file_ops::regular_catalog_file;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibraryMediaOperationInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub asset_ids: Vec<String>,
    pub mode: String,
    pub custom_name: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryMediaOperationResult {
    pub output_path: String,
}

pub(crate) fn safe_stem(value: Option<&str>, fallback: &str) -> Result<String, String> {
    let raw = value
        .filter(|value| !value.trim().is_empty())
        .unwrap_or(fallback)
        .trim();
    let stem: String = raw
        .trim_end_matches(".mp4")
        .chars()
        .take(120)
        .map(|ch| {
            if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
            {
                '_'
            } else {
                ch
            }
        })
        .collect();
    let stem = stem.trim_matches([' ', '.']);
    if stem.is_empty() {
        Err("Tên output không hợp lệ".to_owned())
    } else {
        Ok(stem.to_owned())
    }
}

pub(crate) fn validate_media_operation(
    project: &CreatorProject,
    input: &LibraryMediaOperationInput,
) -> Result<Vec<PathBuf>, String> {
    if project.id != input.project_id || project.updated_at_ms != input.expected_updated_at_ms {
        return Err("Project hoặc revision thao tác media đã stale".to_owned());
    }
    let max = if input.mode == "collage" { 4 } else { 20 };
    if (input.mode != "concat" && input.mode != "collage")
        || input.asset_ids.len() < 2
        || input.asset_ids.len() > max
    {
        return Err("Thao tác media hoặc số file không hợp lệ".to_owned());
    }
    let mut seen = std::collections::HashSet::new();
    let mut paths = Vec::with_capacity(input.asset_ids.len());
    for asset_id in &input.asset_ids {
        if !seen.insert(asset_id) {
            return Err("Danh sách media bị trùng".to_owned());
        }
        let (index, path) = regular_catalog_file(project, asset_id)?;
        let expected_kind = if input.mode == "concat" {
            "video"
        } else {
            "image"
        };
        if project.assets[index].kind != expected_kind {
            return Err(format!(
                "{} chỉ nhận media loại {expected_kind}",
                input.mode
            ));
        }
        paths.push(path);
    }
    Ok(paths)
}

pub(crate) fn next_output_path(directory: &Path, stem: &str) -> PathBuf {
    let desired = directory.join(format!("{stem}.mp4"));
    if !desired.exists() {
        return desired;
    }
    for index in 1..=10_000 {
        let candidate = directory.join(format!("{stem}-{index}.mp4"));
        if !candidate.exists() {
            return candidate;
        }
    }
    directory.join(format!("{stem}-{}.mp4", Uuid::new_v4()))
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
    Err(stderr.lines().rev().take(4).collect::<Vec<_>>().join(" | "))
}

fn ffmpeg_concat_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    let normalized = if let Some(value) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{value}")
    } else if let Some(value) = raw.strip_prefix(r"\\?\") {
        value.to_owned()
    } else {
        raw.into_owned()
    };
    normalized.replace('\\', "/").replace('\'', "'\\''")
}

pub(crate) fn concat_manifest(paths: &[PathBuf]) -> String {
    paths
        .iter()
        .map(|path| format!("file '{}'", ffmpeg_concat_path(path)))
        .collect::<Vec<_>>()
        .join("\n")
}

async fn run_ffmpeg_with_stdin(
    app: &AppHandle,
    args: Vec<String>,
    stdin: String,
) -> Result<(), String> {
    let command: std::process::Command = app
        .shell()
        .sidecar("ffmpeg")
        .map_err(|error| format!("Không tìm thấy FFmpeg sidecar: {error}"))?
        .args(args)
        .into();
    let mut command = tokio::process::Command::from(command);
    command
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    let mut child = command
        .spawn()
        .map_err(|error| format!("Không chạy được FFmpeg: {error}"))?;
    let mut writer = child
        .stdin
        .take()
        .ok_or_else(|| "FFmpeg không mở stdin".to_owned())?;
    writer
        .write_all(stdin.as_bytes())
        .await
        .map_err(|error| format!("Không gửi được danh sách ghép cho FFmpeg: {error}"))?;
    writer
        .shutdown()
        .await
        .map_err(|error| format!("Không đóng được stdin FFmpeg: {error}"))?;
    drop(writer);
    let output = child
        .wait_with_output()
        .await
        .map_err(|error| format!("Không đợi được FFmpeg: {error}"))?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    Err(stderr.lines().rev().take(4).collect::<Vec<_>>().join(" | "))
}

pub(crate) async fn concat_videos(
    app: &AppHandle,
    paths: &[PathBuf],
    output: &Path,
) -> Result<(), String> {
    run_ffmpeg_with_stdin(
        app,
        vec![
            "-hide_banner".into(),
            "-loglevel".into(),
            "error".into(),
            "-f".into(),
            "concat".into(),
            "-safe".into(),
            "0".into(),
            "-protocol_whitelist".into(),
            "file,pipe,fd".into(),
            "-i".into(),
            "-".into(),
            "-c:v".into(),
            "libx264".into(),
            "-preset".into(),
            "veryfast".into(),
            "-crf".into(),
            "21".into(),
            "-pix_fmt".into(),
            "yuv420p".into(),
            "-c:a".into(),
            "aac".into(),
            "-b:a".into(),
            "192k".into(),
            "-movflags".into(),
            "+faststart".into(),
            "-n".into(),
            output.to_string_lossy().into_owned(),
        ],
        concat_manifest(paths),
    )
    .await
    .map_err(|error| {
        format!("Ghép video thất bại (các clip cần tương thích độ phân giải): {error}")
    })
}

async fn collage_images(app: &AppHandle, paths: &[PathBuf], output: &Path) -> Result<(), String> {
    let mut args = vec!["-hide_banner".into(), "-loglevel".into(), "error".into()];
    for path in paths {
        args.extend([
            "-loop".into(),
            "1".into(),
            "-t".into(),
            "5".into(),
            "-i".into(),
            path.to_string_lossy().into_owned(),
        ]);
    }
    let cells = paths.iter().enumerate().map(|(index, _)| {
        format!("[{index}:v]scale=540:960:force_original_aspect_ratio=decrease,pad=540:960:(ow-iw)/2:(oh-ih)/2:black[v{index}]")
    }).collect::<Vec<_>>();
    let inputs = (0..paths.len())
        .map(|index| format!("[v{index}]"))
        .collect::<String>();
    let layout = (0..paths.len())
        .map(|index| format!("{}_{}", (index % 2) * 540, (index / 2) * 960))
        .collect::<Vec<_>>()
        .join("|");
    args.extend([
        "-filter_complex".into(),
        format!(
            "{};{}xstack=inputs={}:layout={}[outv]",
            cells.join(";"),
            inputs,
            paths.len(),
            layout
        ),
        "-map".into(),
        "[outv]".into(),
        "-t".into(),
        "5".into(),
        "-r".into(),
        "30".into(),
        "-c:v".into(),
        "libx264".into(),
        "-pix_fmt".into(),
        "yuv420p".into(),
        "-movflags".into(),
        "+faststart".into(),
        "-n".into(),
        output.to_string_lossy().into_owned(),
    ]);
    run_ffmpeg(app, args)
        .await
        .map_err(|error| format!("Tạo collage thất bại: {error}"))
}

#[tauri::command]
pub async fn library_media_operation(
    app: AppHandle,
    input: LibraryMediaOperationInput,
) -> Result<LibraryMediaOperationResult, String> {
    let project = project_store(&app)?
        .load(&input.project_id)
        .map_err(|error| error.to_string())?;
    let paths = validate_media_operation(&project, &input)?;
    let root = project
        .library_folder
        .as_deref()
        .map(PathBuf::from)
        .filter(|path| path.is_dir())
        .ok_or_else(|| "Project chưa có Library hợp lệ".to_owned())?;
    let output_dir = root.join("Edited");
    fs::create_dir_all(&output_dir)
        .map_err(|error| format!("Không tạo được thư mục Edited: {error}"))?;
    let fallback = if input.mode == "concat" {
        "video-ghep"
    } else {
        "collage"
    };
    let output = next_output_path(
        &output_dir,
        &safe_stem(input.custom_name.as_deref(), fallback)?,
    );
    if input.mode == "concat" {
        concat_videos(&app, &paths, &output).await?;
    } else {
        collage_images(&app, &paths, &output).await?;
    }
    Ok(LibraryMediaOperationResult {
        output_path: output.to_string_lossy().into_owned(),
    })
}
