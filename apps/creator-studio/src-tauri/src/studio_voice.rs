use crate::asset_provenance::verify_library_folder;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;
use tauri_plugin_shell::{process::CommandEvent, ShellExt};
use uuid::Uuid;

const MAX_ACTIVE_JOBS: usize = 5;
const MAX_INPUT_BYTES: u64 = 1024 * 1024 * 1024;
const MAX_STDERR_BYTES: usize = 32_768;
const JOB_TIMEOUT: Duration = Duration::from_secs(15 * 60);
static ACTIVE_JOBS: AtomicUsize = AtomicUsize::new(0);

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields, default)]
pub struct VoiceEnhanceOptions {
    highpass_hz: Option<f64>,
    warmth_gain_db: Option<f64>,
    denoise_db: Option<f64>,
    deesser: Option<f64>,
    compressor_ratio: Option<f64>,
    compressor_threshold_db: Option<f64>,
    pitch_semitones: Option<f64>,
    playback_speed: Option<f64>,
    presence_gain_db: Option<f64>,
    loudness_lufs: Option<f64>,
    bitrate_kbps: Option<u16>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VoiceEnhanceInput {
    input_path: String,
    library_root: String,
    options: Option<VoiceEnhanceOptions>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceEnhanceProgress {
    job_id: String,
    ratio: f64,
    message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceEnhanceResult {
    job_id: String,
    output_path: String,
    duration_sec: f64,
}

#[derive(Clone, Copy)]
struct ResolvedOptions {
    highpass_hz: f64,
    warmth_gain_db: f64,
    denoise_db: f64,
    deesser: f64,
    compressor_ratio: f64,
    compressor_threshold_db: f64,
    pitch_semitones: f64,
    playback_speed: f64,
    presence_gain_db: f64,
    loudness_lufs: f64,
    bitrate_kbps: u16,
}

struct ActiveJob;

impl ActiveJob {
    fn acquire() -> Result<Self, String> {
        ACTIVE_JOBS
            .fetch_update(Ordering::AcqRel, Ordering::Acquire, |active| {
                (active < MAX_ACTIVE_JOBS).then_some(active + 1)
            })
            .map_err(|_| "Chỉ được enhance đồng thời tối đa 5 bản voice".to_owned())?;
        Ok(Self)
    }
}

impl Drop for ActiveJob {
    fn drop(&mut self) {
        ACTIVE_JOBS.fetch_sub(1, Ordering::AcqRel);
    }
}

fn bounded(value: f64, range: std::ops::RangeInclusive<f64>, name: &str) -> Result<f64, String> {
    if !value.is_finite() || !range.contains(&value) {
        return Err(format!("{name} nằm ngoài giới hạn"));
    }
    Ok(value)
}

fn resolve_options(value: Option<VoiceEnhanceOptions>) -> Result<ResolvedOptions, String> {
    let value = value.unwrap_or_default();
    Ok(ResolvedOptions {
        highpass_hz: bounded(value.highpass_hz.unwrap_or(80.0), 0.0..=300.0, "highpassHz")?,
        warmth_gain_db: bounded(
            value.warmth_gain_db.unwrap_or(0.0),
            0.0..=12.0,
            "warmthGainDb",
        )?,
        denoise_db: bounded(value.denoise_db.unwrap_or(-20.0), -80.0..=0.0, "denoiseDb")?,
        deesser: bounded(value.deesser.unwrap_or(0.5), 0.0..=1.0, "deesser")?,
        compressor_ratio: bounded(
            value.compressor_ratio.unwrap_or(3.0),
            1.0..=20.0,
            "compressorRatio",
        )?,
        compressor_threshold_db: bounded(
            value.compressor_threshold_db.unwrap_or(-18.0),
            -80.0..=0.0,
            "compressorThresholdDb",
        )?,
        pitch_semitones: bounded(
            value.pitch_semitones.unwrap_or(0.0),
            -6.0..=6.0,
            "pitchSemitones",
        )?,
        playback_speed: bounded(
            value.playback_speed.unwrap_or(1.25),
            0.25..=4.0,
            "playbackSpeed",
        )?,
        presence_gain_db: bounded(
            value.presence_gain_db.unwrap_or(3.0),
            0.0..=12.0,
            "presenceGainDb",
        )?,
        loudness_lufs: bounded(
            value.loudness_lufs.unwrap_or(-16.0),
            -24.0..=-9.0,
            "loudnessLufs",
        )?,
        bitrate_kbps: value.bitrate_kbps.unwrap_or(192).clamp(64, 320),
    })
}

fn append_tempo(parts: &mut Vec<String>, speed: f64) {
    if (speed - 1.0).abs() < 0.01 {
        return;
    }
    let mut value = speed.clamp(0.25, 4.0);
    while value > 2.000_001 {
        parts.push("atempo=2.0".to_owned());
        value /= 2.0;
    }
    while value < 0.499_999 {
        parts.push("atempo=0.5".to_owned());
        value /= 0.5;
    }
    parts.push(format!("atempo={value:.4}"));
}

fn build_filter_chain(options: ResolvedOptions) -> String {
    let mut parts = Vec::new();
    if options.highpass_hz > 0.0 {
        parts.push(format!("highpass=f={}", options.highpass_hz));
    }
    if options.warmth_gain_db > 0.01 {
        parts.push(format!(
            "equalizer=f=120:width_type=h:width=100:g={}",
            options.warmth_gain_db
        ));
    }
    if options.denoise_db < 0.0 {
        parts.push(format!(
            "afftdn=nf={}",
            options.denoise_db.clamp(-80.0, -20.0)
        ));
    }
    if options.deesser > 0.01 {
        parts.push(format!(
            "equalizer=f=6500:width_type=h:width=2000:g={:.2}",
            -(options.deesser * 8.0)
        ));
    }
    if options.compressor_ratio > 1.01 {
        parts.push(format!(
            "acompressor=threshold={}dB:ratio={}:attack=5:release=50:makeup=2",
            options.compressor_threshold_db, options.compressor_ratio
        ));
    }
    if options.pitch_semitones.abs() > 0.01 {
        parts.push(format!(
            "rubberband=pitch={:.6}:formant=preserved:pitchq=quality",
            2_f64.powf(options.pitch_semitones / 12.0)
        ));
    }
    append_tempo(&mut parts, options.playback_speed);
    if options.presence_gain_db > 0.01 {
        parts.push(format!(
            "equalizer=f=3000:width_type=h:width=2000:g={}",
            options.presence_gain_db
        ));
    }
    parts.push(format!(
        "loudnorm=I={}:TP=-1.5:LRA=11",
        options.loudness_lufs
    ));
    parts.join(",")
}

fn validate_source(
    root: &Path,
    source: &Path,
    allowed: impl Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    let metadata =
        fs::symlink_metadata(source).map_err(|_| "Không đọc được file voice".to_owned())?;
    if metadata.file_type().is_symlink()
        || !metadata.is_file()
        || metadata.len() == 0
        || metadata.len() > MAX_INPUT_BYTES
    {
        return Err("Voice phải là regular file 1..1024 MiB, không symlink".to_owned());
    }
    let source = source
        .canonicalize()
        .map_err(|_| "Không canonicalize được file voice".to_owned())?;
    let extension = source
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !matches!(extension.as_str(), "mp3" | "wav" | "m4a") {
        return Err("Voice chỉ hỗ trợ MP3, WAV hoặc M4A".to_owned());
    }
    if !source.starts_with(root) && !allowed(&source) {
        return Err("Voice nằm ngoài Library hoặc chưa được chọn qua hộp thoại Creator".to_owned());
    }
    Ok(source)
}

fn output_path(root: &Path, source: &Path) -> Result<PathBuf, String> {
    let directory = root.join("Edited").join("auto-voice");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Không tạo được folder auto-voice: {error}"))?;
    let directory = directory
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !directory.starts_with(root) {
        return Err("Folder voice thoát khỏi Library".to_owned());
    }
    let stem: String = source
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .chars()
        .take(50)
        .map(|ch| {
            if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
            {
                '_'
            } else {
                ch
            }
        })
        .collect();
    Ok(directory.join(format!("{}_enhanced_{}.mp3", stem.trim(), Uuid::new_v4())))
}

fn validate_output(root: &Path, output: &Path) -> Result<PathBuf, String> {
    let metadata =
        fs::symlink_metadata(output).map_err(|_| "FFmpeg không tạo được file voice".to_owned())?;
    if metadata.file_type().is_symlink() || !metadata.is_file() || metadata.len() == 0 {
        return Err("File voice đầu ra không hợp lệ".to_owned());
    }
    let output = output
        .canonicalize()
        .map_err(|_| "Không canonicalize được file voice đầu ra".to_owned())?;
    if !output.starts_with(root) {
        return Err("File voice đầu ra thoát khỏi Library".to_owned());
    }
    Ok(output)
}

fn duration_from_banner(line: &str) -> Option<f64> {
    let value = line.split("Duration: ").nth(1)?.split(',').next()?;
    let mut parts = value.split(':');
    Some(
        parts.next()?.parse::<f64>().ok()? * 3600.0
            + parts.next()?.parse::<f64>().ok()? * 60.0
            + parts.next()?.parse::<f64>().ok()?,
    )
}

fn progress_seconds(line: &str) -> Option<f64> {
    line.strip_prefix("out_time_us=")
        .or_else(|| line.strip_prefix("out_time_ms="))?
        .trim()
        .parse::<f64>()
        .ok()
        .map(|value| value / 1_000_000.0)
}

#[tauri::command]
pub async fn studio_voice_enhance(
    app: AppHandle,
    input: VoiceEnhanceInput,
    on_progress: Channel<VoiceEnhanceProgress>,
) -> Result<VoiceEnhanceResult, String> {
    let _active = ActiveJob::acquire()?;
    let root =
        verify_library_folder(&app, &input.library_root).map_err(|error| error.to_string())?;
    let source = validate_source(&root, Path::new(&input.input_path), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    let options = resolve_options(input.options)?;
    let output = output_path(&root, &source)?;
    let job_id = Uuid::new_v4().to_string();
    let args = vec![
        "-hide_banner".to_owned(),
        "-nostdin".to_owned(),
        "-n".to_owned(),
        "-i".to_owned(),
        source.to_string_lossy().into_owned(),
        "-af".to_owned(),
        build_filter_chain(options),
        "-ar".to_owned(),
        "48000".to_owned(),
        "-c:a".to_owned(),
        "libmp3lame".to_owned(),
        "-b:a".to_owned(),
        format!("{}k", options.bitrate_kbps),
        "-progress".to_owned(),
        "pipe:1".to_owned(),
        output.to_string_lossy().into_owned(),
    ];
    let (mut events, child) = app
        .shell()
        .sidecar("ffmpeg")
        .map_err(|error| format!("Không tìm thấy FFmpeg: {error}"))?
        .args(args)
        .spawn()
        .map_err(|error| format!("Không chạy được FFmpeg: {error}"))?;
    let _ = on_progress.send(VoiceEnhanceProgress {
        job_id: job_id.clone(),
        ratio: 0.0,
        message: "Đang enhance…".to_owned(),
    });
    let mut stderr = String::new();
    let mut input_duration = 0.0_f64;
    let mut output_duration = 0.0_f64;
    let run = async {
        while let Some(event) = events.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    if let Some(seconds) = progress_seconds(&line) {
                        output_duration = output_duration.max(seconds);
                        let ratio = if input_duration > 0.0 {
                            (seconds / input_duration).clamp(0.0, 0.99)
                        } else {
                            0.0
                        };
                        on_progress
                            .send(VoiceEnhanceProgress {
                                job_id: job_id.clone(),
                                ratio,
                                message: format!("Enhance {seconds:.1}s"),
                            })
                            .map_err(|_| "Cửa sổ Voice Agent đã đóng".to_owned())?;
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    if input_duration == 0.0 {
                        input_duration = duration_from_banner(&line).unwrap_or(0.0);
                    }
                    if stderr.len() < MAX_STDERR_BYTES {
                        stderr.push_str(&line);
                        stderr.push('\n');
                    }
                }
                CommandEvent::Error(error) => return Err(error),
                CommandEvent::Terminated(status) => {
                    return if status.code == Some(0) {
                        Ok(())
                    } else {
                        Err(format!(
                            "FFmpeg exit {:?}: {}",
                            status.code,
                            stderr
                                .chars()
                                .rev()
                                .take(1200)
                                .collect::<String>()
                                .chars()
                                .rev()
                                .collect::<String>()
                        ))
                    }
                }
                _ => {}
            }
        }
        Err("FFmpeg kết thúc mà không trả trạng thái".to_owned())
    };
    match tokio::time::timeout(JOB_TIMEOUT, run).await {
        Ok(Ok(())) => {}
        Ok(Err(error)) => {
            let _ = child.kill();
            return Err(error);
        }
        Err(_) => {
            let _ = child.kill();
            return Err("Enhance voice quá 15 phút".to_owned());
        }
    }
    let output = validate_output(&root, &output)?;
    let duration_sec = if output_duration > 0.0 {
        output_duration
    } else {
        input_duration
    };
    let _ = on_progress.send(VoiceEnhanceProgress {
        job_id: job_id.clone(),
        ratio: 1.0,
        message: format!("Xong · {duration_sec:.1}s"),
    });
    Ok(VoiceEnhanceResult {
        job_id,
        output_path: output.to_string_lossy().into_owned(),
        duration_sec,
    })
}

#[cfg(test)]
#[path = "studio_voice_tests.rs"]
mod tests;
