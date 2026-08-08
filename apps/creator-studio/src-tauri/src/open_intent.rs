use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_fs::FsExt;

const MAX_SIBLINGS: usize = 300;
pub const MAIN_WINDOW_LABEL: &str = "main";
pub const VIEWER_WINDOW_LABEL: &str = "viewer";

#[derive(Clone, Copy, Debug, Default)]
pub struct QueuedLaunch {
    pub workspace: bool,
    pub files: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum CreatorOpenIntent {
    Workspace {
        workspace: &'static str,
        #[serde(skip_serializing_if = "Option::is_none", rename = "intentId")]
        intent_id: Option<u64>,
    },
    Files {
        items: Vec<CreatorFileItem>,
        index: usize,
    },
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatorFileItem {
    path: String,
    name: String,
    kind: &'static str,
    size_bytes: u64,
    modified_at_ms: u64,
}

#[derive(Default)]
pub struct CreatorOpenIntentState(Mutex<HashMap<String, VecDeque<CreatorOpenIntent>>>);

impl CreatorOpenIntentState {
    fn push(&self, window_label: &str, intent: CreatorOpenIntent) -> Result<(), String> {
        self.0
            .lock()
            .map_err(|_| "Hàng đợi mở tệp bị khóa".to_owned())?
            .entry(window_label.to_owned())
            .or_default()
            .push_back(intent);
        Ok(())
    }

    fn drain(&self, window_label: &str) -> Result<Vec<CreatorOpenIntent>, String> {
        Ok(self
            .0
            .lock()
            .map_err(|_| "Hàng đợi mở tệp bị khóa".to_owned())?
            .entry(window_label.to_owned())
            .or_default()
            .drain(..)
            .collect())
    }

    fn move_all(&self, from: &str, to: &str) -> Result<(), String> {
        let mut queues = self
            .0
            .lock()
            .map_err(|_| "Hàng đợi mở tệp bị khóa".to_owned())?;
        let moved = queues
            .entry(from.to_owned())
            .or_default()
            .drain(..)
            .collect::<Vec<_>>();
        queues.entry(to.to_owned()).or_default().extend(moved);
        Ok(())
    }
}

fn viewer_kind(path: &Path) -> Option<&'static str> {
    let extension = path
        .extension()
        .map(|value| value.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    Some(match extension.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "avif" | "ico" => "image",
        "mp4" | "webm" | "mkv" | "mov" | "m4v" | "avi" | "mpeg" | "mpg" | "wmv" => "video",
        "mp3" | "wav" | "m4a" | "aac" | "flac" | "ogg" | "opus" | "weba" | "wma" => "audio",
        "pdf" | "htm" | "html" | "shtml" | "mhtml" | "xht" | "xhtml" | "svg" | "txt" | "md"
        | "srt" | "vtt" | "json" | "csv" => "document",
        _ => "document",
    })
}

fn validate_file(raw: &str) -> Result<PathBuf, String> {
    if raw.trim().is_empty() || raw.chars().count() > 4096 {
        return Err("Đường dẫn tệp không hợp lệ".to_owned());
    }
    let requested = PathBuf::from(raw);
    let link = fs::symlink_metadata(&requested).map_err(|_| "Tệp không còn tồn tại".to_owned())?;
    if link.file_type().is_symlink() || !link.is_file() {
        return Err("Tệp phải là regular file, không symlink".to_owned());
    }
    requested
        .canonicalize()
        .map_err(|_| "Không canonicalize được tệp".to_owned())
}

fn file_item(path: &Path) -> Result<CreatorFileItem, String> {
    let metadata = path
        .metadata()
        .map_err(|_| "Không đọc được metadata tệp".to_owned())?;
    let modified_at_ms = metadata
        .modified()
        .ok()
        .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
        .map(|value| value.as_millis() as u64)
        .unwrap_or(0);
    Ok(CreatorFileItem {
        path: path.to_string_lossy().into_owned(),
        name: path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("Tệp")
            .to_owned(),
        kind: viewer_kind(path).ok_or_else(|| "Định dạng tệp chưa được hỗ trợ".to_owned())?,
        size_bytes: metadata.len(),
        modified_at_ms,
    })
}

fn build_files_intent(anchor: &Path) -> Result<CreatorOpenIntent, String> {
    let anchor = validate_file(&anchor.to_string_lossy())?;
    let parent = anchor
        .parent()
        .ok_or_else(|| "Tệp không có thư mục cha".to_owned())?;
    let mut paths = vec![anchor.clone()];
    if let Ok(entries) = fs::read_dir(parent) {
        for entry in entries.flatten() {
            if paths.len() >= MAX_SIBLINGS {
                break;
            }
            let path = entry.path();
            if path == anchor || viewer_kind(&path).is_none() {
                continue;
            }
            let Ok(link) = fs::symlink_metadata(&path) else {
                continue;
            };
            if link.file_type().is_symlink() || !link.is_file() {
                continue;
            }
            if let Ok(canonical) = path.canonicalize() {
                paths.push(canonical);
            }
        }
    }
    paths.sort_by(|left, right| {
        left.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_lowercase()
            .cmp(
                &right
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_lowercase(),
            )
    });
    paths.dedup();
    let index = paths.iter().position(|path| path == &anchor).unwrap_or(0);
    let items = paths
        .iter()
        .map(|path| file_item(path))
        .collect::<Result<Vec<_>, _>>()?;
    if items.is_empty() {
        return Err("Không có tệp nào để xem".to_owned());
    }
    Ok(CreatorOpenIntent::Files { items, index })
}

fn parse_args(args: &[String]) -> (Option<&'static str>, Vec<PathBuf>) {
    let versioned = args.iter().any(|arg| arg == "--creator-intent-version=1");
    let workspace = versioned
        .then(|| {
            args.iter().find_map(|arg| match arg.as_str() {
                "--creator-workspace=script" => Some("script"),
                "--creator-workspace=library" => Some("library"),
                "--creator-workspace=studio" => Some("studio"),
                _ => None,
            })
        })
        .flatten();
    let files = args
        .iter()
        .skip(1)
        .filter_map(|arg| {
            if let Some(value) = arg.strip_prefix("--creator-open-file=") {
                return versioned.then(|| PathBuf::from(value));
            }
            if arg.starts_with('-') {
                return None;
            }
            Some(PathBuf::from(arg))
        })
        .collect();
    (workspace, files)
}

fn allow_files(app: &AppHandle, intent: &CreatorOpenIntent) -> Result<(), String> {
    let CreatorOpenIntent::Files { items, .. } = intent else {
        return Ok(());
    };
    for item in items {
        app.fs_scope()
            .allow_file(&item.path)
            .map_err(|_| "Không cấp được quyền đọc tệp ngoài".to_owned())?;
        app.asset_protocol_scope()
            .allow_file(&item.path)
            .map_err(|_| "Không cấp được asset URL cho tệp ngoài".to_owned())?;
    }
    Ok(())
}

pub fn queue_launch_args(app: &AppHandle, args: &[String]) -> Result<QueuedLaunch, String> {
    let (workspace, files) = parse_args(args);
    let state = app.state::<CreatorOpenIntentState>();
    let mut queued = QueuedLaunch::default();
    if let Some(workspace) = workspace {
        state.push(
            MAIN_WINDOW_LABEL,
            CreatorOpenIntent::Workspace {
                workspace,
                intent_id: None,
            },
        )?;
        queued.workspace = true;
    }
    if let Some(anchor) = files.first() {
        let intent = build_files_intent(anchor)?;
        allow_files(app, &intent)?;
        state.push(VIEWER_WINDOW_LABEL, intent)?;
        queued.files = true;
    }
    Ok(queued)
}

pub fn queue_workspace(
    app: &AppHandle,
    workspace: &str,
    intent_id: Option<u64>,
) -> Result<(), String> {
    let workspace = match workspace {
        "script" => "script",
        "library" => "library",
        "studio" => "studio",
        _ => return Err("Workspace Creator không hợp lệ".to_owned()),
    };
    app.state::<CreatorOpenIntentState>().push(
        MAIN_WINDOW_LABEL,
        CreatorOpenIntent::Workspace {
            workspace,
            intent_id,
        },
    )
}

pub fn notify_renderer(app: &AppHandle, window_label: &str) {
    let _ = app.emit_to(window_label, "creator-open-intents-ready", ());
}

pub fn show_or_create_viewer(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(VIEWER_WINDOW_LABEL) {
        window.show().map_err(|error| error.to_string())?;
        window.set_focus().map_err(|error| error.to_string())?;
        notify_renderer(app, VIEWER_WINDOW_LABEL);
        return Ok(());
    }
    let mut builder = WebviewWindowBuilder::new(
        app,
        VIEWER_WINDOW_LABEL,
        WebviewUrl::App("index.html?window=viewer".into()),
    )
    .title("Creator Viewer")
    .inner_size(900.0, 620.0)
    .min_inner_size(720.0, 480.0)
    .center()
    .resizable(true)
    .decorations(false);
    if let Some(icon) = app.default_window_icon() {
        builder = builder
            .icon(icon.clone())
            .map_err(|error| error.to_string())?;
    }
    builder.build().map_err(|error| error.to_string())?;
    Ok(())
}

pub fn reroute_viewer_to_main(app: &AppHandle) -> Result<(), String> {
    app.state::<CreatorOpenIntentState>()
        .move_all(VIEWER_WINDOW_LABEL, MAIN_WINDOW_LABEL)
}

#[tauri::command]
pub fn creator_claim_open_intents(
    window: WebviewWindow,
    state: State<'_, CreatorOpenIntentState>,
) -> Result<Vec<CreatorOpenIntent>, String> {
    state.drain(window.label())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_versioned_workspace_and_every_positional_file_input() {
        let args = vec![
            "creator.exe".to_owned(),
            "--creator-intent-version=1".to_owned(),
            "--creator-workspace=library".to_owned(),
            "--unknown=value".to_owned(),
            "C:\\Media\\ảnh ngoài.png".to_owned(),
            "C:\\Temp\\script.exe".to_owned(),
        ];
        let (workspace, files) = parse_args(&args);
        assert_eq!(workspace, Some("library"));
        assert_eq!(
            files,
            vec![
                PathBuf::from("C:\\Media\\ảnh ngoài.png"),
                PathBuf::from("C:\\Temp\\script.exe"),
            ]
        );
    }

    #[test]
    fn parses_all_creator_workspaces_from_versioned_intent() {
        for workspace in ["script", "library", "studio"] {
            let args = vec![
                "creator.exe".to_owned(),
                "--creator-intent-version=1".to_owned(),
                format!("--creator-workspace={workspace}"),
            ];
            let (parsed, files) = parse_args(&args);
            assert_eq!(parsed, Some(workspace));
            assert!(files.is_empty());
        }
    }

    #[test]
    fn rejects_unversioned_creator_flags_but_keeps_os_file_association_path() {
        let args = vec![
            "creator.exe".to_owned(),
            "--creator-workspace=library".to_owned(),
            "--creator-open-file=C:\\Media\\from-desktop.png".to_owned(),
            "C:\\Media\\from-windows.png".to_owned(),
        ];
        let (workspace, files) = parse_args(&args);
        assert_eq!(workspace, None);
        assert_eq!(files, vec![PathBuf::from("C:\\Media\\from-windows.png")]);
    }

    #[test]
    fn builds_browsable_sibling_intent_around_opened_file() {
        let root = tempfile::tempdir().unwrap();
        fs::write(root.path().join("1.png"), b"image").unwrap();
        fs::write(root.path().join("2.mp4"), b"video").unwrap();
        fs::write(root.path().join("ignore.exe"), b"binary").unwrap();
        let intent = build_files_intent(&root.path().join("2.mp4")).unwrap();
        let CreatorOpenIntent::Files { items, index } = intent else {
            panic!("files intent")
        };
        assert_eq!(items.len(), 3);
        assert_eq!(items[index].name, "2.mp4");
    }

    #[test]
    fn builds_viewer_intent_for_code_binary_and_extensionless_files() {
        let root = tempfile::tempdir().unwrap();
        fs::write(
            root.path().join("component.tsx"),
            b"export const View = () => null;",
        )
        .unwrap();
        fs::write(root.path().join("archive.zip"), b"PK\x03\x04").unwrap();
        fs::write(root.path().join("README"), b"").unwrap();

        let intent = build_files_intent(&root.path().join("component.tsx")).unwrap();
        let CreatorOpenIntent::Files { items, index } = intent else {
            panic!("files intent")
        };

        assert_eq!(items.len(), 3);
        assert_eq!(items[index].name, "component.tsx");
        assert!(items.iter().all(|item| item.kind == "document"));
    }

    #[test]
    fn classifies_extended_media_without_treating_psd_as_browser_image() {
        assert_eq!(viewer_kind(Path::new("voice.opus")), Some("audio"));
        assert_eq!(viewer_kind(Path::new("movie.mpg")), Some("video"));
        assert_eq!(viewer_kind(Path::new("design.psd")), Some("document"));
        assert_eq!(viewer_kind(Path::new("component.tsx")), Some("document"));
    }

    #[test]
    fn keeps_main_and_viewer_intent_queues_isolated() {
        let state = CreatorOpenIntentState::default();
        state
            .push(
                MAIN_WINDOW_LABEL,
                CreatorOpenIntent::Workspace {
                    workspace: "script",
                    intent_id: None,
                },
            )
            .unwrap();
        state
            .push(
                VIEWER_WINDOW_LABEL,
                CreatorOpenIntent::Workspace {
                    workspace: "library",
                    intent_id: None,
                },
            )
            .unwrap();

        let main = state.drain(MAIN_WINDOW_LABEL).unwrap();
        let viewer = state.drain(VIEWER_WINDOW_LABEL).unwrap();
        assert!(matches!(
            main.as_slice(),
            [CreatorOpenIntent::Workspace {
                workspace: "script",
                intent_id: None,
            }]
        ));
        assert!(matches!(
            viewer.as_slice(),
            [CreatorOpenIntent::Workspace {
                workspace: "library",
                intent_id: None,
            }]
        ));
    }
}
