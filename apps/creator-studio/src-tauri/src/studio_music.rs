use crate::asset_provenance::verify_library_folder;
use crate::studio_music_binary::{ensure_ytdlp, trace_music_backend};
use crate::studio_music_process::{
    download, search, validate_search, validate_video_id, MusicSearchResult,
};
use crate::tts_job_types::CancellationToken;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tauri::ipc::Channel;
use tauri::{AppHandle, State};
use uuid::Uuid;

const MAX_ACTIVE_DOWNLOADS: usize = 2;

#[derive(Clone, Default)]
pub struct StudioMusicRuntime {
    jobs: Arc<Mutex<HashMap<String, CancellationToken>>>,
}

impl StudioMusicRuntime {
    fn register(&self, job_id: &str, token: CancellationToken) -> Result<(), String> {
        let mut jobs = self
            .jobs
            .lock()
            .map_err(|_| "Music job registry bị lỗi".to_owned())?;
        if jobs.len() >= MAX_ACTIVE_DOWNLOADS {
            return Err("Chỉ được tải đồng thời tối đa 2 bài BGM".to_owned());
        }
        jobs.insert(job_id.to_owned(), token);
        Ok(())
    }

    fn cancel(&self, job_id: &str) -> Result<bool, String> {
        let jobs = self
            .jobs
            .lock()
            .map_err(|_| "Music job registry bị lỗi".to_owned())?;
        let Some(token) = jobs.get(job_id) else {
            return Ok(false);
        };
        token.cancel();
        Ok(true)
    }

    fn finish(&self, job_id: &str) {
        if let Ok(mut jobs) = self.jobs.lock() {
            jobs.remove(job_id);
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MusicSearchInput {
    query: String,
    limit: Option<u8>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MusicDownloadInput {
    video_id: String,
    title: String,
    library_root: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicDownloadStart {
    job_id: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(
    tag = "type",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub enum MusicDownloadEvent {
    Progress {
        job_id: String,
        ratio: f64,
        message: String,
    },
    Finished {
        job_id: String,
        ok: bool,
        output_path: Option<String>,
        error: Option<String>,
    },
}

fn validate_title(value: &str) -> Result<String, String> {
    let value = value.trim();
    if value.is_empty() || value.chars().count() > 300 || value.chars().any(char::is_control) {
        return Err("Tiêu đề BGM phải có 1..300 ký tự".to_owned());
    }
    Ok(value.to_owned())
}

#[tauri::command]
pub async fn studio_music_search(
    app: AppHandle,
    input: MusicSearchInput,
) -> Result<Vec<MusicSearchResult>, String> {
    trace_music_backend("search-command-entry");
    let (query, limit) = validate_search(&input.query, input.limit)?;
    let binary = ensure_ytdlp(&app).await?;
    trace_music_backend("search-process-start");
    search(&binary, &query, limit).await
}

#[tauri::command]
pub async fn studio_music_download(
    app: AppHandle,
    runtime: State<'_, StudioMusicRuntime>,
    input: MusicDownloadInput,
    on_event: Channel<MusicDownloadEvent>,
) -> Result<MusicDownloadStart, String> {
    let video_id = validate_video_id(&input.video_id)?;
    let title = validate_title(&input.title)?;
    let root =
        verify_library_folder(&app, &input.library_root).map_err(|error| error.to_string())?;
    let binary = ensure_ytdlp(&app).await?;
    let job_id = Uuid::new_v4().to_string();
    let token = CancellationToken::new();
    runtime.register(&job_id, token.clone())?;
    let owned_runtime = runtime.inner().clone();
    let owned_job_id = job_id.clone();
    tauri::async_runtime::spawn(async move {
        let progress_job_id = owned_job_id.clone();
        let progress_token = token.clone();
        let progress_channel = on_event.clone();
        let result = tauri::async_runtime::spawn_blocking(move || {
            download(
                &binary,
                &root,
                &video_id,
                &title,
                &token,
                |ratio, message| {
                    if progress_channel
                        .send(MusicDownloadEvent::Progress {
                            job_id: progress_job_id.clone(),
                            ratio,
                            message,
                        })
                        .is_err()
                    {
                        progress_token.cancel();
                    }
                },
            )
            .map(|path| path.to_string_lossy().into_owned())
        })
        .await
        .map_err(|_| "Music download worker bị dừng".to_owned())
        .and_then(|value| value);
        owned_runtime.finish(&owned_job_id);
        let event = match result {
            Ok(output_path) => MusicDownloadEvent::Finished {
                job_id: owned_job_id,
                ok: true,
                output_path: Some(output_path),
                error: None,
            },
            Err(error) => MusicDownloadEvent::Finished {
                job_id: owned_job_id,
                ok: false,
                output_path: None,
                error: Some(error),
            },
        };
        let _ = on_event.send(event);
    });
    Ok(MusicDownloadStart { job_id })
}

#[tauri::command]
pub fn studio_music_cancel(
    runtime: State<'_, StudioMusicRuntime>,
    job_id: String,
) -> Result<bool, String> {
    Uuid::parse_str(&job_id).map_err(|_| "Music job ID không hợp lệ".to_owned())?;
    runtime.cancel(&job_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runtime_caps_concurrency_and_cancel_without_deleting_jobs() {
        let runtime = StudioMusicRuntime::default();
        let first = CancellationToken::new();
        runtime.register("one", first.clone()).unwrap();
        runtime.register("two", CancellationToken::new()).unwrap();
        assert!(runtime.register("three", CancellationToken::new()).is_err());
        assert_eq!(runtime.cancel("one").unwrap(), true);
        assert!(first.is_canceled());
        assert_eq!(runtime.cancel("missing").unwrap(), false);
        runtime.finish("one");
        assert!(runtime.register("three", CancellationToken::new()).is_ok());
    }

    #[test]
    fn title_rejects_control_and_unbounded_input() {
        assert_eq!(validate_title(" Nhạc Việt ").unwrap(), "Nhạc Việt");
        assert!(validate_title("bad\nname").is_err());
        assert!(validate_title(&"x".repeat(301)).is_err());
    }
}
