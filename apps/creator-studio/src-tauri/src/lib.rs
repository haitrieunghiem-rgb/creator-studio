mod asset_provenance;
mod codex_cli;
mod commands;
mod creator_ai_draft_store;
mod creator_ai_store;
mod creator_ai_types;
mod creator_intelligence;
mod creator_intelligence_drafts;
mod creator_intelligence_types;
pub mod director;
mod director_evidence;
mod director_evidence_validation;
pub mod domain;
mod export_commands;
mod export_record_store;
mod export_records;
pub mod library;
mod library_editor;
mod library_file_ops;
mod library_image_edit;
mod library_media_ops;
mod library_shared_file_ops;
mod library_snapshot;
mod library_video_concat;
mod library_video_trim;
mod open_intent;
mod resource_fonts;
mod resource_library;
mod script_ai;
mod source_binding;
mod source_binding_commands;
pub mod store;
pub mod studio_agent;
mod studio_music;
mod studio_music_binary;
mod studio_music_process;
mod studio_visual_commands;
mod studio_visual_evidence;
mod studio_visual_review;
mod studio_voice;
mod temporal_commands;
mod temporal_error;
mod temporal_evidence;
mod temporal_jpeg;
mod temporal_manifest;
mod temporal_manifest_types;
mod temporal_refinement;
mod temporal_refinement_output;
mod tts_artifact_store;
mod tts_cache;
mod tts_cache_io;
mod tts_commands;
mod tts_credentials;
mod tts_job_engine;
mod tts_job_registry;
mod tts_job_types;
mod tts_job_validation;
mod tts_minimax;
mod tts_minimax_client;
mod tts_narration;
mod tts_project;
mod vertex_auth;
mod video_trim;
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

fn main_window(app: &tauri::AppHandle) -> Result<WebviewWindow, String> {
    if let Some(window) = app.get_webview_window(open_intent::MAIN_WINDOW_LABEL) {
        return Ok(window);
    }
    let mut builder = WebviewWindowBuilder::new(
        app,
        open_intent::MAIN_WINDOW_LABEL,
        WebviewUrl::App("index.html".into()),
    )
    .title("Creator Studio")
    .inner_size(1200.0, 720.0)
    .min_inner_size(980.0, 680.0)
    .center()
    .resizable(true)
    .decorations(false);
    if let Some(icon) = app.default_window_icon() {
        builder = builder
            .icon(icon.clone())
            .map_err(|error| error.to_string())?;
    }
    builder.build().map_err(|error| error.to_string())
}

fn show_main_window(app: &tauri::AppHandle, notify: bool) {
    let Ok(window) = main_window(app).inspect_err(|error| {
        eprintln!("[CreatorStudio] không tạo được cửa sổ chính: {error}");
    }) else {
        return;
    };
    let _ = window.show();
    let _ = window.set_focus();
    if notify {
        open_intent::notify_renderer(app, open_intent::MAIN_WINDOW_LABEL);
    }
}

fn should_keep_main_window(queued: open_intent::QueuedLaunch) -> bool {
    !queued.files || queued.workspace
}

fn recover_viewer_in_main(app: &tauri::AppHandle, error: &str) {
    eprintln!("[CreatorStudio] không tạo được viewer riêng: {error}");
    if let Err(queue_error) = open_intent::reroute_viewer_to_main(app) {
        eprintln!("[CreatorStudio] không khôi phục được viewer trong main: {queue_error}");
    }
    show_main_window(app, true);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .manage(open_intent::CreatorOpenIntentState::default())
        .setup(|app| {
            let launch_args = std::env::args().collect::<Vec<_>>();
            let queued = match open_intent::queue_launch_args(app.handle(), &launch_args) {
                Ok(queued) => queued,
                Err(error) => {
                    eprintln!("[CreatorStudio] bỏ qua launch intent không hợp lệ: {error}");
                    open_intent::QueuedLaunch::default()
                }
            };
            let keep_main = should_keep_main_window(queued);
            if queued.files {
                match open_intent::show_or_create_viewer(app.handle()) {
                    Ok(()) if !keep_main => {
                        if let Some(main) = app.get_webview_window(open_intent::MAIN_WINDOW_LABEL) {
                            if let Err(error) = main.destroy() {
                                eprintln!("[CreatorStudio] không dỡ được main ẩn: {error}");
                            }
                        }
                    }
                    Ok(()) => {}
                    Err(error) => recover_viewer_in_main(app.handle(), &error),
                }
            }
            if keep_main {
                show_main_window(app.handle(), false);
            }
            app.manage(tts_commands::TtsRuntime::new());
            app.manage(studio_music::StudioMusicRuntime::default());
            app.manage(
                studio_visual_commands::StudioVisualRuntime::from_app(app.handle())
                    .map_err(std::io::Error::other)?,
            );
            Ok(())
        })
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            match open_intent::queue_launch_args(app, &args) {
                Ok(queued) => {
                    if queued.workspace || (!queued.workspace && !queued.files) {
                        show_main_window(app, true);
                    }
                    if queued.files {
                        let handle = app.clone();
                        std::thread::spawn(move || {
                            if let Err(error) = open_intent::show_or_create_viewer(&handle) {
                                recover_viewer_in_main(&handle, &error);
                            }
                        });
                    }
                }
                Err(error) => eprintln!("[CreatorStudio] bỏ qua single-instance intent: {error}"),
            }
        }))
        .on_window_event(|window, event| {
            if window.label() != open_intent::VIEWER_WINDOW_LABEL
                || !matches!(event, &tauri::WindowEvent::Destroyed)
            {
                return;
            }
            let app = window.app_handle();
            let main_visible = app
                .get_webview_window(open_intent::MAIN_WINDOW_LABEL)
                .and_then(|main| main.is_visible().ok())
                .unwrap_or(false);
            if !main_visible {
                app.exit(0);
            }
        })
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init());
    builder
        .invoke_handler(tauri::generate_handler![
            open_intent::creator_claim_open_intents,
            commands::project_list,
            commands::project_create,
            commands::project_save,
            commands::project_delete,
            commands::library_scan,
            library_editor::library_image_read,
            library_editor::library_edited_image_save,
            library_image_edit::library_image_edit,
            library_snapshot::shared_library_snapshot,
            library_shared_file_ops::shared_library_asset_open,
            library_shared_file_ops::shared_library_root_open,
            library_shared_file_ops::shared_library_asset_rename,
            library_shared_file_ops::shared_library_document_read,
            library_shared_file_ops::shared_library_assets_trash,
            library_video_concat::shared_library_video_concat,
            library_video_trim::shared_library_video_trim,
            library_file_ops::library_asset_rename,
            library_file_ops::library_asset_soft_delete,
            library_file_ops::library_document_read,
            library_media_ops::library_media_operation,
            resource_library::resource_library_status,
            resource_library::resource_library_set_root,
            resource_fonts::resource_font_list,
            resource_fonts::resource_font_import,
            script_ai::script_short_options,
            script_ai::script_sentence_texts,
            script_ai::script_sections_regenerate,
            creator_intelligence::creator_ai_status,
            creator_intelligence::creator_ai_auto_cut_begin,
            creator_intelligence::creator_knowledge_put,
            creator_intelligence::creator_voice_sample_add,
            creator_intelligence::creator_learning_set_enabled,
            creator_intelligence::creator_ai_draft_mark_applied,
            creator_intelligence::script_intelligence_run,
            creator_intelligence::script_learning_record_correction,
            commands::director_run,
            commands::studio_agent_turn,
            studio_music::studio_music_search,
            studio_music::studio_music_download,
            studio_music::studio_music_cancel,
            studio_voice::studio_voice_enhance,
            source_binding_commands::source_binding_verify,
            export_commands::export_record_append,
            studio_visual_commands::studio_visual_begin,
            studio_visual_commands::studio_visual_put_frame,
            studio_visual_commands::studio_visual_consume_review,
            studio_visual_commands::studio_visual_abort,
            temporal_commands::temporal_refine_project,
            tts_commands::tts_minimax_credential_status,
            tts_commands::tts_minimax_set_api_key,
            tts_commands::tts_generate_project,
            tts_commands::tts_cancel,
            tts_commands::tts_job_status,
            video_trim::video_trim,
        ])
        .run(tauri::generate_context!())
        .expect("không thể khởi chạy Creator Studio");
}

#[cfg(test)]
#[path = "creator_ai_store_tests.rs"]
mod creator_ai_store_tests;

#[cfg(test)]
#[path = "creator_ai_draft_store_tests.rs"]
mod creator_ai_draft_store_tests;

#[cfg(test)]
#[path = "creator_intelligence_tests.rs"]
mod creator_intelligence_tests;

#[cfg(test)]
#[path = "temporal_candidate_tests.rs"]
mod temporal_candidate_tests;

#[cfg(test)]
#[path = "source_binding_commands_tests.rs"]
mod source_binding_commands_tests;

#[cfg(test)]
#[path = "video_trim_tests.rs"]
mod video_trim_tests;

#[cfg(test)]
#[path = "library_file_ops_tests.rs"]
mod library_file_ops_tests;

#[cfg(test)]
#[path = "library_media_ops_tests.rs"]
mod library_media_ops_tests;

#[cfg(test)]
mod lightweight_window_tests {
    use super::*;

    #[test]
    fn keeps_main_only_for_normal_or_workspace_launches() {
        assert!(should_keep_main_window(
            open_intent::QueuedLaunch::default()
        ));
        assert!(!should_keep_main_window(
            open_intent::QueuedLaunch {
                workspace: false,
                files: true,
            }
        ));
        assert!(should_keep_main_window(
            open_intent::QueuedLaunch {
                workspace: true,
                files: true,
            }
        ));
    }
}
