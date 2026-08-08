use crate::commands::project_store;
use crate::domain::{now_ms, CreatorProject};
use crate::export_record_store::record_verified_export;
use std::path::PathBuf;
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;

const MAX_EXPORT_PATH_CHARS: usize = 32_767;

#[tauri::command]
pub async fn export_record_append(
    app: AppHandle,
    project_id: String,
    expected_updated_at_ms: u64,
    path: String,
) -> Result<CreatorProject, String> {
    if path.trim().is_empty() || path.chars().count() > MAX_EXPORT_PATH_CHARS {
        return Err("Đường dẫn export rỗng hoặc quá dài".to_owned());
    }
    let requested_path = PathBuf::from(path);
    if !app.fs_scope().is_allowed(&requested_path) {
        return Err("File export chưa được hộp thoại Save cấp quyền".to_owned());
    }
    let store = project_store(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        record_verified_export(
            &store,
            &project_id,
            expected_updated_at_ms,
            &requested_path,
            now_ms(),
        )
    })
    .await
    .map_err(|_| "Luồng ghi export record bị gián đoạn".to_owned())?
}
